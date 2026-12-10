'use strict';

const {
  CATEGORIES,
  EVENT_TYPES,
  MODULES,
  POS_STATUSES,
  STATUSES,
} = require('../domain/constants');
const { DomainError, ERROR_CODES } = require('../domain/errors');
const { ApiError } = require('./api-error');

const FORBIDDEN_BODY_KEYS = Object.freeze([
  'code',
  'status',
  'posStatus',
  'items',
  '_id',
  'totalCents',
]);

const DEFAULT_ACTORS = Object.freeze({
  pos: 'POS',
  driver: 'Driver',
  customer: 'Cliente',
  system: 'Sistema',
});

const ORDER_LIMIT = Object.freeze({ fallback: 100, min: 1, max: 200 });
const EVENT_LIMIT = Object.freeze({ fallback: 200, min: 1, max: 500 });

function invalidPayload(message) {
  return new ApiError(400, 'INVALID_PAYLOAD', message);
}

function asBody(body) {
  if (body === null || body === undefined) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw invalidPayload('El cuerpo de la petición debe ser un objeto.');
  }
  for (const key of FORBIDDEN_BODY_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      throw invalidPayload(`El campo ${key} no se acepta en el cuerpo de la petición.`);
    }
  }
  return body;
}

function requireString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw invalidPayload(`${field} es obligatorio y debe ser texto.`);
  }
  return value.trim();
}

function optionalString(value, field) {
  if (value === undefined || value === null) return undefined;
  return requireString(value, field);
}

function parseEnum(value, allowed, field) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw invalidPayload(`${field} no es un valor permitido.`);
  }
  return value;
}

function parseModule(value, fallback = 'pos') {
  if (value === undefined) return fallback;
  return parseEnum(value, MODULES, 'module');
}

function parseActor(value, module) {
  if (value === undefined) return DEFAULT_ACTORS[module];
  return requireString(value, 'actor');
}

function parseCustomer(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    throw new DomainError(ERROR_CODES.CUSTOMER_DATA_REQUIRED);
  }

  const name = typeof customer.name === 'string' ? customer.name.trim() : '';
  const phone = typeof customer.phone === 'string' ? customer.phone.trim() : '';
  const address = typeof customer.address === 'string' ? customer.address.trim() : '';

  if (!name || !phone || !address) {
    throw new DomainError(ERROR_CODES.CUSTOMER_DATA_REQUIRED);
  }

  return { name, phone, address };
}

function parseSelection(selection) {
  if (!Array.isArray(selection) || selection.length === 0) {
    throw new DomainError(ERROR_CODES.EMPTY_ORDER);
  }

  const seen = new Set();

  return selection.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }
    if (typeof entry.productId !== 'string' || !entry.productId.trim()) {
      throw invalidPayload('productId es obligatorio y debe ser texto.');
    }
    if (!Number.isInteger(entry.quantity) || entry.quantity < 1) {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }
    if (seen.has(entry.productId)) {
      throw new DomainError(
        ERROR_CODES.DUPLICATE_ITEM,
        `El producto ${entry.productId} está repetido en el pedido.`,
      );
    }
    seen.add(entry.productId);

    return { productId: entry.productId, quantity: entry.quantity };
  });
}

function parseCreateOrder(body) {
  const data = asBody(body);
  const restaurantId = requireString(data.restaurantId, 'restaurantId');
  const customer = parseCustomer(data.customer);
  const selection = parseSelection(data.selection);
  const actor = data.actor === undefined ? customer.name : requireString(data.actor, 'actor');

  return { restaurantId, customer, selection, actor };
}

function parseTransition(body) {
  const data = asBody(body);
  const to = parseEnum(data.to, STATUSES, 'to');

  if (to === 'out_for_delivery') {
    throw new ApiError(
      409,
      'DISPATCH_REQUIRED',
      'El despacho se realiza con PATCH /api/orders/:code/dispatch.',
    );
  }

  let driverId;
  if (to === 'delivered') {
    driverId = requireString(data.driverId, 'driverId');
  } else if (data.driverId !== undefined) {
    throw invalidPayload('driverId solo se acepta cuando el pedido se entrega.');
  }

  const module = parseModule(data.module);
  const actor = parseActor(data.actor, module);

  return { to, module, actor, driverId: driverId === undefined ? null : driverId };
}

function parseDispatch(body) {
  const data = asBody(body);
  const driverId = requireString(data.driverId, 'driverId');
  const module = parseModule(data.module);
  const actor = parseActor(data.actor, module);

  return { driverId, module, actor };
}

function parsePayment(body) {
  const data = asBody(body);
  const module = parseModule(data.module);
  const actor = parseActor(data.actor, module);

  return { module, actor };
}

function parseLimit(value, { fallback, min, max }) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw invalidPayload('limit debe ser un entero positivo.');
  }

  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < min || limit > max) {
    throw invalidPayload(`limit debe estar entre ${min} y ${max}.`);
  }
  return limit;
}

function parseBoolean(value, field) {
  if (value === undefined) return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw invalidPayload(`${field} solo acepta true o false.`);
}

function parseQueryString(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !value.trim()) {
    throw invalidPayload(`${field} debe ser texto.`);
  }
  return value.trim();
}

function parseOrderFilters(query = {}) {
  const filter = {};
  if (query.status !== undefined) {
    filter.status = parseEnum(query.status, STATUSES, 'status');
  }
  if (query.posStatus !== undefined) {
    filter.posStatus = parseEnum(query.posStatus, POS_STATUSES, 'posStatus');
  }
  const driverId = parseQueryString(query.driverId, 'driverId');
  if (driverId !== undefined) filter.driverId = driverId;
  const restaurantId = parseQueryString(query.restaurantId, 'restaurantId');
  if (restaurantId !== undefined) filter.restaurantId = restaurantId;

  return { filter, limit: parseLimit(query.limit, ORDER_LIMIT) };
}

function parseEventFilters(query = {}) {
  const filter = {};
  const orderId = parseQueryString(query.orderId, 'orderId');
  if (orderId !== undefined) filter.orderId = orderId;
  if (query.type !== undefined) {
    filter.type = parseEnum(query.type, EVENT_TYPES, 'type');
  }
  if (query.module !== undefined) {
    filter.module = parseEnum(query.module, MODULES, 'module');
  }
  const traceId = parseQueryString(query.traceId, 'traceId');
  if (traceId !== undefined) filter.traceId = traceId;

  return { filter, limit: parseLimit(query.limit, EVENT_LIMIT) };
}

function parseProductFilters(query = {}) {
  const filter = {};
  if (query.category !== undefined) {
    filter.category = parseEnum(query.category, CATEGORIES, 'category');
  }
  const available = parseBoolean(query.available, 'available');
  if (available !== undefined) filter.available = available;
  const restaurantId = parseQueryString(query.restaurantId, 'restaurantId');
  if (restaurantId !== undefined) filter.restaurantId = restaurantId;

  return { filter };
}

function parseDriverFilters(query = {}) {
  const filter = {};
  const active = parseBoolean(query.active, 'active');
  if (active !== undefined) filter.active = active;
  const restaurantId = parseQueryString(query.restaurantId, 'restaurantId');
  if (restaurantId !== undefined) filter.restaurantId = restaurantId;

  return { filter };
}

function parseRestaurantFilters(query = {}) {
  const filter = {};
  const active = parseBoolean(query.active, 'active');
  if (active !== undefined) filter.active = active;

  return { filter };
}

module.exports = {
  FORBIDDEN_BODY_KEYS,
  parseCreateOrder,
  parseTransition,
  parseDispatch,
  parsePayment,
  parseOrderFilters,
  parseEventFilters,
  parseProductFilters,
  parseDriverFilters,
  parseRestaurantFilters,
};
