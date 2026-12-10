'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createOrderFromPayload } = require('../orders-service');

const TRACE_ID = 'trace_test_123';

const RESTAURANT = {
  _id: 'rest_01',
  name: 'La Milpa',
  branch: 'Roma Norte',
  active: true,
};

const PRODUCTS = [
  { _id: 'p2', name: 'Tacos de birria', priceCents: 14500, available: true },
  { _id: 'p5', name: 'Agua de jamaica', priceCents: 3500, available: true },
  { _id: 'p9', name: 'Postre agotado', priceCents: 5000, available: false },
];

const SEED_CODES = ['DOS-1041', 'DOS-1042', 'DOS-1043', 'DOS-1044'];

function makeRepos() {
  const state = {
    orders: SEED_CODES.map((code) => ({ code })),
    events: [],
  };

  const repos = {
    restaurants: {
      byId: async (id) => (id === RESTAURANT._id ? { ...RESTAURANT } : null),
    },
    products: {
      byIds: async (ids) => PRODUCTS.filter((product) => ids.includes(product._id)),
    },
    orders: {
      listCodes: async () => state.orders.map((order) => ({ code: order.code })),
      create: async (doc) => {
        state.orders.push(doc);
        return { ...doc, _id: 'mongo-order-id' };
      },
      remove: async (code) => {
        state.orders = state.orders.filter((order) => order.code !== code);
      },
    },
    events: {
      create: async (event) => {
        state.events.push(event);
        return event;
      },
    },
  };

  return { repos, state };
}

function payload(overrides = {}) {
  return {
    restaurantId: 'rest_01',
    customer: {
      name: 'María González',
      phone: '555 010 2020',
      address: 'Colima 145, Roma Norte',
    },
    selection: [
      { productId: 'p2', quantity: 2 },
      { productId: 'p5', quantity: 1 },
    ],
    ...overrides,
  };
}

async function rejects(fn, code, statusCode) {
  await assert.rejects(fn, (error) => {
    assert.equal(error.code, code);
    if (statusCode !== undefined) assert.equal(error.statusCode, statusCode);
    return true;
  });
}

test('createOrderFromPayload crea DOS-1045 con totales y evento de auditoría', async () => {
  const { repos, state } = makeRepos();

  const result = await createOrderFromPayload(payload(), { repos, traceId: TRACE_ID });

  assert.equal(result.order.code, 'DOS-1045');
  assert.equal(result.order.status, 'created');
  assert.equal(result.order.posStatus, 'draft');
  assert.equal(result.order.driverId, null);
  assert.equal(result.order.subtotalCents, 32500);
  assert.equal(result.order.totalCents, 32500);
  assert.deepEqual(result.order.customer, payload().customer);
  assert.equal(result.order.items.length, 2);
  assert.equal(result.order.items[0].lineTotalCents, 29000);

  assert.equal(result.event.orderId, 'DOS-1045');
  assert.equal(result.event.type, 'created');
  assert.equal(result.event.from, null);
  assert.equal(result.event.to, 'created');
  assert.equal(result.event.module, 'customer');
  assert.equal(result.event.actor, 'María González');
  assert.equal(result.event.traceId, TRACE_ID);

  assert.equal(state.orders.length, SEED_CODES.length + 1);
  assert.equal(state.events.length, 1);
});

test('createOrderFromPayload respeta el actor explícito', async () => {
  const { repos } = makeRepos();

  const result = await createOrderFromPayload(payload({ actor: 'POS' }), {
    repos,
    traceId: TRACE_ID,
  });

  assert.equal(result.event.actor, 'POS');
});

test('createOrderFromPayload falla con restaurante inexistente sin escribir', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      createOrderFromPayload(payload({ restaurantId: 'rest_99' }), {
        repos,
        traceId: TRACE_ID,
      }),
    'RESTAURANT_NOT_FOUND',
    404,
  );

  assert.equal(state.orders.length, SEED_CODES.length);
  assert.equal(state.events.length, 0);
});

test('createOrderFromPayload falla con producto inexistente', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      createOrderFromPayload(
        payload({ selection: [{ productId: 'p404', quantity: 1 }] }),
        { repos, traceId: TRACE_ID },
      ),
    'PRODUCT_NOT_FOUND',
    400,
  );

  assert.equal(state.orders.length, SEED_CODES.length);
  assert.equal(state.events.length, 0);
});

test('createOrderFromPayload falla con producto no disponible', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      createOrderFromPayload(
        payload({ selection: [{ productId: 'p9', quantity: 1 }] }),
        { repos, traceId: TRACE_ID },
      ),
    'PRODUCT_UNAVAILABLE',
    409,
  );

  assert.equal(state.orders.length, SEED_CODES.length);
  assert.equal(state.events.length, 0);
});

test('createOrderFromPayload falla con selección vacía', async () => {
  const { repos } = makeRepos();

  await rejects(
    () => createOrderFromPayload(payload({ selection: [] }), { repos, traceId: TRACE_ID }),
    'EMPTY_ORDER',
    400,
  );
});

test('createOrderFromPayload falla con producto repetido', async () => {
  const { repos } = makeRepos();

  await rejects(
    () =>
      createOrderFromPayload(
        payload({
          selection: [
            { productId: 'p2', quantity: 1 },
            { productId: 'p2', quantity: 2 },
          ],
        }),
        { repos, traceId: TRACE_ID },
      ),
    'DUPLICATE_ITEM',
    400,
  );
});

test('createOrderFromPayload compensa el pedido si falla el evento', async () => {
  const { repos, state } = makeRepos();
  repos.events.create = async () => {
    throw new Error('audit down');
  };

  await rejects(
    () => createOrderFromPayload(payload(), { repos, traceId: TRACE_ID }),
    'AUDIT_WRITE_FAILED',
    500,
  );

  assert.equal(state.orders.length, SEED_CODES.length);
  assert.equal(state.events.length, 0);
});

test('createOrderFromPayload reintenta el código tras un E11000', async () => {
  const { repos, state } = makeRepos();
  let attempts = 0;

  repos.orders.create = async (doc) => {
    attempts += 1;
    if (attempts === 1) {
      state.orders.push({ code: doc.code });
      const error = new Error('duplicate key');
      error.code = 11000;
      throw error;
    }
    state.orders.push(doc);
    return doc;
  };

  const result = await createOrderFromPayload(payload(), { repos, traceId: TRACE_ID });

  assert.equal(attempts, 2);
  assert.equal(result.order.code, 'DOS-1046');
  assert.equal(result.event.orderId, 'DOS-1046');
  assert.equal(state.events.length, 1);
});

test('createOrderFromPayload responde CODE_CONFLICT tras 3 colisiones', async () => {
  const { repos, state } = makeRepos();
  let attempts = 0;

  repos.orders.create = async () => {
    attempts += 1;
    const error = new Error('duplicate key');
    error.code = 11000;
    throw error;
  };

  await rejects(
    () => createOrderFromPayload(payload(), { repos, traceId: TRACE_ID }),
    'CODE_CONFLICT',
    409,
  );

  assert.equal(attempts, 3);
  assert.equal(state.events.length, 0);
});
