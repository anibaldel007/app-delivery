'use strict';

const { createOrder, closePayment } = require('../domain/orders');
const { applyTransition } = require('../domain/transitions');
const { nowIso } = require('../domain/format');
const { ApiError } = require('./api-error');
const { nextOrderCode } = require('./order-code');

const MAX_CODE_ATTEMPTS = 3;

const TRANSITION_MODULES = Object.freeze({
  confirmed: Object.freeze(['pos']),
  preparing: Object.freeze(['pos']),
  ready: Object.freeze(['pos']),
  cancelled: Object.freeze(['pos', 'customer', 'driver']),
  delivered: Object.freeze(['driver']),
});

const DISPATCH_MODULES = Object.freeze(['pos', 'driver']);

function isDuplicateKey(error) {
  return Boolean(error) && error.code === 11000;
}

function catalogFromProducts(products) {
  return products.map((product) => ({
    id: product._id ?? product.id,
    name: product.name,
    priceCents: product.priceCents,
    available: product.available,
  }));
}

async function createOrderFromPayload(payload, { repos, traceId } = {}) {
  const restaurant = await repos.restaurants.byId(payload.restaurantId);
  if (!restaurant) {
    throw new ApiError(404, 'RESTAURANT_NOT_FOUND', 'El restaurante no existe.');
  }

  const productIds = payload.selection.map((item) => item.productId);
  const products = await repos.products.byIds(productIds);
  const catalog = catalogFromProducts(products);

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
    const codes = await repos.orders.listCodes();
    const code = nextOrderCode(codes);

    const { order, event } = createOrder(
      {
        code,
        restaurant: { id: restaurant._id ?? restaurant.id, branch: restaurant.branch },
        customer: payload.customer,
        selection: payload.selection,
        catalog,
      },
      { now: nowIso(), traceId },
    );

    // El dominio firma el evento con el nombre del cliente; la API permite un actor explícito.
    if (payload.actor !== undefined && payload.actor !== null) {
      event.actor = payload.actor;
    }

    try {
      const createdOrder = await repos.orders.create(order);
      try {
        const createdEvent = await repos.events.create(event);
        return { order: createdOrder, event: createdEvent };
      } catch (eventError) {
        await repos.orders.remove(code).catch(() => {});
        throw new ApiError(
          500,
          'AUDIT_WRITE_FAILED',
          'No se pudo registrar el evento de auditoría del pedido.',
        );
      }
    } catch (error) {
      if (isDuplicateKey(error)) continue;
      throw error;
    }
  }

  throw new ApiError(
    409,
    'CODE_CONFLICT',
    'No se pudo asignar un código único al pedido. Vuelve a intentarlo.',
  );
}

function driverForDomain(driver) {
  return { id: driver._id ?? driver.id, active: driver.active };
}

async function writeTransition(repos, previous, next, event) {
  const updated = await repos.orders.updateIfCurrentStatus(previous.code, previous.status, {
    status: next.status,
    posStatus: next.posStatus,
    driverId: next.driverId,
    updatedAt: next.updatedAt,
  });

  if (!updated) {
    throw new ApiError(
      409,
      'ORDER_CHANGED',
      'El pedido cambió mientras se procesaba la solicitud. Vuelve a intentarlo.',
    );
  }

  try {
    const createdEvent = await repos.events.create(event);
    return { order: updated, event: createdEvent };
  } catch (error) {
    await repos.orders
      .restore(previous.code, {
        status: previous.status,
        posStatus: previous.posStatus,
        driverId: previous.driverId,
        updatedAt: previous.updatedAt,
      })
      .catch(() => {});
    throw new ApiError(
      500,
      'AUDIT_WRITE_FAILED',
      'No se pudo registrar el evento de auditoría del pedido.',
    );
  }
}

async function transitionOrder(payload, { repos, traceId } = {}) {
  if (payload.to === 'out_for_delivery') {
    throw new ApiError(
      409,
      'DISPATCH_REQUIRED',
      'El despacho se realiza con PATCH /api/orders/:code/dispatch.',
    );
  }

  const allowedModules = TRANSITION_MODULES[payload.to];
  if (allowedModules && !allowedModules.includes(payload.module)) {
    throw new ApiError(
      403,
      'MODULE_NOT_ALLOWED',
      `El módulo ${payload.module} no puede solicitar la transición a ${payload.to}.`,
    );
  }

  const order = await repos.orders.byCode(payload.code);
  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'El pedido no existe.');
  }

  let drivers = [];
  if (payload.to === 'delivered' && payload.driverId) {
    const driver = await repos.drivers.byId(payload.driverId);
    if (driver) drivers = [driverForDomain(driver)];
  }

  const { order: next, event } = applyTransition(order, payload.to, {
    actor: payload.actor,
    module: payload.module,
    drivers,
    driverId: payload.driverId,
    now: nowIso(),
    traceId,
  });

  return writeTransition(repos, order, next, event);
}

async function dispatchOrder(payload, { repos, traceId } = {}) {
  if (!DISPATCH_MODULES.includes(payload.module)) {
    throw new ApiError(
      403,
      'MODULE_NOT_ALLOWED',
      `El módulo ${payload.module} no puede despachar pedidos.`,
    );
  }

  const order = await repos.orders.byCode(payload.code);
  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'El pedido no existe.');
  }

  const driver = await repos.drivers.byId(payload.driverId);
  if (!driver) {
    throw new ApiError(404, 'DRIVER_NOT_FOUND', 'El repartidor no existe.');
  }
  if (driver.active !== true) {
    throw new ApiError(409, 'DRIVER_INACTIVE', 'El repartidor no está activo.');
  }

  const { order: next, event } = applyTransition(order, 'out_for_delivery', {
    actor: payload.actor,
    module: payload.module,
    drivers: [driverForDomain(driver)],
    driverId: payload.driverId,
    now: nowIso(),
    traceId,
  });

  return writeTransition(repos, order, next, event);
}

async function closeOrderPayment(payload, { repos, traceId } = {}) {
  if (payload.module !== 'pos') {
    throw new ApiError(
      403,
      'MODULE_NOT_ALLOWED',
      `El módulo ${payload.module} no puede cobrar pedidos.`,
    );
  }

  const order = await repos.orders.byCode(payload.code);
  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'El pedido no existe.');
  }

  const { order: next, event } = closePayment(order, {
    actor: payload.actor,
    module: payload.module,
    now: nowIso(),
    traceId,
  });

  return writeTransition(repos, order, next, event);
}

async function listOrders({ filter, limit }, { repos } = {}) {
  return repos.orders.list(filter, limit);
}

module.exports = {
  createOrderFromPayload,
  transitionOrder,
  dispatchOrder,
  closeOrderPayment,
  listOrders,
};
