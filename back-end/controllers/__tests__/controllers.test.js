'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const ordersController = require('../orders-controller');
const catalogController = require('../catalog-controller');
const eventsController = require('../events-controller');
const ordersService = require('../../services/orders-service');
const catalogService = require('../../services/catalog-service');
const eventsService = require('../../services/events-service');
const { ApiError } = require('../../services/api-error');
const requestTrace = require('../../middlewares/requestTrace');
const asyncHandler = require('../../middlewares/asyncHandler');
const globalErrorHandler = require('../../middlewares/globalErrorHandler');

const TRACE_ID = 'trace_controller_test';

const ORDER = {
  code: 'DOS-1041',
  restaurantId: 'rest_01',
  branch: 'Roma Norte',
  customer: { name: 'Diego Ramírez', phone: '555 010 2020', address: 'Orizaba 120' },
  items: [
    {
      productId: 'p2',
      name: 'Tacos de birria',
      unitPriceCents: 14500,
      quantity: 2,
      lineTotalCents: 29000,
    },
  ],
  subtotalCents: 29000,
  totalCents: 29000,
  status: 'created',
  posStatus: 'draft',
  driverId: null,
  createdAt: new Date('2026-12-08T17:54:00.000Z'),
  updatedAt: new Date('2026-12-08T17:54:00.000Z'),
};

const EVENT = {
  _id: 'evt_01',
  orderId: 'DOS-1041',
  type: 'created',
  label: 'Pedido creado',
  from: null,
  to: 'created',
  actor: 'Diego Ramírez',
  module: 'customer',
  timestamp: new Date('2026-12-08T17:54:00.000Z'),
  traceId: TRACE_ID,
  driverId: null,
};

function makeRes() {
  const res = { statusCode: 200, headers: {}, body: undefined };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.set = (name, value) => {
    res.headers[name.toLowerCase()] = value;
    return res;
  };
  res.location = (value) => res.set('Location', value);
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

function makeReq({ body = {}, params = {}, query = {} } = {}) {
  return { body, params, query, traceId: TRACE_ID };
}

function withTrace(req) {
  const res = makeRes();
  requestTrace(req, res, () => {});
  return res;
}

async function run(handler) {
  const req = handler.req;
  const res = handler.res;
  const error = { value: undefined };
  await asyncHandler(handler.fn)(req, res, (err) => {
    error.value = err;
  });
  return { res, error: error.value };
}

async function withPatch(target, patches, fn) {
  const original = {};
  for (const [key, value] of Object.entries(patches)) {
    original[key] = target[key];
    target[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of Object.entries(original)) {
      target[key] = value;
    }
  }
}

test('create responde 201, Location, order y event serializados', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      createOrderFromPayload: async (payload, context) => {
        received = { payload, context };
        return { order: ORDER, event: EVENT };
      },
    },
    async () => {
      const req = makeReq({
        body: {
          restaurantId: 'rest_01',
          customer: { name: 'Diego Ramírez', phone: '555 010 2020', address: 'Orizaba 120' },
          selection: [{ productId: 'p2', quantity: 2 }],
        },
      });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.create });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 201);
      assert.equal(res.headers.location, '/api/orders/DOS-1041');
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.order.code, 'DOS-1041');
      assert.equal(res.body.order.createdAt, '2026-12-08T17:54:00.000Z');
      assert.equal(res.body.event.id, 'evt_01');
      assert.equal(res.body.event.timestamp, '2026-12-08T17:54:00.000Z');
      assert.equal('_id' in res.body.event, false);

      assert.deepEqual(received.payload, {
        restaurantId: 'rest_01',
        customer: { name: 'Diego Ramírez', phone: '555 010 2020', address: 'Orizaba 120' },
        selection: [{ productId: 'p2', quantity: 2 }],
        actor: 'Diego Ramírez',
      });
      assert.equal(received.context.traceId, req.traceId);
      assert.ok(received.context.repos, 'el controlador inyecta los repositorios');
    },
  );
});

test('list responde 200 con pedidos serializados y filtros parseados', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      listOrders: async (args) => {
        received = args;
        return [ORDER];
      },
    },
    async () => {
      const req = makeReq({ query: { status: 'created', limit: '50' } });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.list });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.length, 1);
      assert.equal(res.body[0].code, 'DOS-1041');
      assert.equal(res.body[0].createdAt, '2026-12-08T17:54:00.000Z');
      assert.deepEqual(received, {
        filter: { status: 'created' },
        limit: 50,
      });
    },
  );
});

test('list usa los límites por defecto cuando no hay query', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      listOrders: async (args) => {
        received = args;
        return [];
      },
    },
    async () => {
      const req = makeReq();
      const res = withTrace(req);
      await run({ req, res, fn: ordersController.list });

      assert.deepEqual(received, { filter: {}, limit: 100 });
    },
  );
});

test('transition responde 200 con order y event', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      transitionOrder: async (payload, context) => {
        received = { payload, context };
        return { order: { ...ORDER, status: 'confirmed' }, event: EVENT };
      },
    },
    async () => {
      const req = makeReq({
        params: { code: 'DOS-1041' },
        body: { to: 'confirmed', module: 'pos', actor: 'POS' },
      });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.transition });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.order.status, 'confirmed');
      assert.equal(res.body.event.id, 'evt_01');
      assert.deepEqual(received.payload, {
        code: 'DOS-1041',
        to: 'confirmed',
        module: 'pos',
        actor: 'POS',
        driverId: null,
      });
      assert.equal(received.context.traceId, req.traceId);
    },
  );
});

test('dispatch responde 200 con order y event', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      dispatchOrder: async (payload, context) => {
        received = { payload, context };
        return {
          order: { ...ORDER, status: 'out_for_delivery', driverId: 'driver_01' },
          event: EVENT,
        };
      },
    },
    async () => {
      const req = makeReq({
        params: { code: 'DOS-1043' },
        body: { driverId: 'driver_01', module: 'pos', actor: 'POS' },
      });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.dispatch });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.order.status, 'out_for_delivery');
      assert.equal(res.body.order.driverId, 'driver_01');
      assert.deepEqual(received.payload, {
        code: 'DOS-1043',
        driverId: 'driver_01',
        module: 'pos',
        actor: 'POS',
      });
    },
  );
});

test('payment responde 200 con order y event', async () => {
  let received = null;

  await withPatch(
    ordersService,
    {
      closeOrderPayment: async (payload, context) => {
        received = { payload, context };
        return {
          order: { ...ORDER, status: 'delivered', posStatus: 'paid' },
          event: { ...EVENT, type: 'payment_closed' },
        };
      },
    },
    async () => {
      const req = makeReq({
        params: { code: 'DOS-1044' },
        body: { module: 'pos', actor: 'POS' },
      });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.payment });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.order.posStatus, 'paid');
      assert.equal(res.body.event.type, 'payment_closed');
      assert.deepEqual(received.payload, {
        code: 'DOS-1044',
        module: 'pos',
        actor: 'POS',
      });
    },
  );
});

test('errors de servicio se propagan a next y el handler responde con traceId', async () => {
  const failure = new ApiError(409, 'INVALID_TRANSITION', 'Transición inválida.');

  await withPatch(
    ordersService,
    {
      transitionOrder: async () => {
        throw failure;
      },
    },
    async () => {
      const req = makeReq({
        params: { code: 'DOS-1041' },
        body: { to: 'confirmed', module: 'pos', actor: 'POS' },
      });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: ordersController.transition });

      assert.equal(error, failure);

      const errorRes = makeRes();
      globalErrorHandler(error, req, errorRes, () => {});
      assert.equal(errorRes.statusCode, 409);
      assert.equal(errorRes.headers['x-trace-id'], req.traceId);
      assert.equal(errorRes.body.code, 'INVALID_TRANSITION');
      assert.equal(errorRes.body.traceId, req.traceId);
    },
  );
});

test('errores de validación se propagan a next con INVALID_PAYLOAD', async () => {
  const req = makeReq({
    params: { code: 'DOS-1041' },
    body: { to: 'inventado', module: 'pos' },
  });
  const res = withTrace(req);
  const { error } = await run({ req, res, fn: ordersController.transition });

  assert.ok(error);
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, 'INVALID_PAYLOAD');
});

test('catalog controllers responden 200 con entidades serializadas', async () => {
  const restaurant = {
    _id: 'rest_01',
    name: 'La Milpa',
    branch: 'Roma Norte',
    city: 'CDMX',
    initials: 'LM',
    currency: 'BOB',
    timeZone: 'America/La_Paz',
    active: true,
  };
  const product = {
    _id: 'p2',
    restaurantId: 'rest_01',
    name: 'Tacos de birria',
    description: 'Tres tacos',
    category: 'Platos fuertes',
    priceCents: 14500,
    photo: 1,
    available: true,
  };
  const driver = { _id: 'driver_01', restaurantId: 'rest_01', name: 'Luis', active: true };

  await withPatch(
    catalogService,
    {
      listRestaurants: async () => [restaurant],
      listProducts: async () => [product],
      listDrivers: async () => [driver],
    },
    async () => {
      const cases = [
        { fn: catalogController.restaurants, expected: restaurant.name },
        { fn: catalogController.products, expected: product.name },
        { fn: catalogController.drivers, expected: driver.name },
      ];

      for (const { fn, expected } of cases) {
        const req = makeReq();
        const res = withTrace(req);
        const { error } = await run({ req, res, fn });

        assert.equal(error, undefined);
        assert.equal(res.statusCode, 200);
        assert.equal(res.headers['x-trace-id'], req.traceId);
        assert.equal(res.body.length, 1);
        assert.equal(res.body[0].name, expected);
        assert.equal('_id' in res.body[0], false);
      }
    },
  );
});

test('events controller responde 200 con eventos serializados', async () => {
  let received = null;

  await withPatch(
    eventsService,
    {
      listEvents: async (args) => {
        received = args;
        return [EVENT];
      },
    },
    async () => {
      const req = makeReq({ query: { orderId: 'DOS-1041' } });
      const res = withTrace(req);
      const { error } = await run({ req, res, fn: eventsController.list });

      assert.equal(error, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['x-trace-id'], req.traceId);
      assert.equal(res.body.length, 1);
      assert.equal(res.body[0].id, 'evt_01');
      assert.equal(res.body[0].timestamp, '2026-12-08T17:54:00.000Z');
      assert.equal('_id' in res.body[0], false);
      assert.deepEqual(received, { filter: { orderId: 'DOS-1041' }, limit: 200 });
    },
  );
});
