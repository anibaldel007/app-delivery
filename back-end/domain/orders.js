'use strict';

const {
  EVENT_TYPE,
  MODULE,
  ORDER_CODE_PATTERN,
  POS_STATUS,
  STATUS,
} = require('./constants');
const { DomainError, ERROR_CODES } = require('./errors');
const { buildEvent } = require('./events');
const { nowIso } = require('./format');
const { buildOrderItems, orderTotals } = require('./totals');

function normalizeCustomer(customer) {
  const name = typeof customer?.name === 'string' ? customer.name.trim() : '';
  const phone = typeof customer?.phone === 'string' ? customer.phone.trim() : '';
  const address = typeof customer?.address === 'string' ? customer.address.trim() : '';

  if (!name || !phone || !address) {
    throw new DomainError(ERROR_CODES.CUSTOMER_DATA_REQUIRED);
  }

  return { name, phone, address };
}

function createOrder(input = {}, ctx = {}) {
  const { code, restaurant, customer, selection, catalog } = input;

  if (typeof code !== 'string' || !ORDER_CODE_PATTERN.test(code.trim())) {
    throw new DomainError(ERROR_CODES.INVALID_ORDER_CODE);
  }
  if (!restaurant || typeof restaurant !== 'object' || !restaurant.id || !restaurant.branch) {
    throw new DomainError(ERROR_CODES.INVALID_RESTAURANT);
  }

  const normalizedCustomer = normalizeCustomer(customer);
  const items = buildOrderItems(selection, catalog);
  const totals = orderTotals(items);
  const timestamp = ctx.now === undefined ? nowIso() : ctx.now;

  const event = buildEvent({
    orderId: code.trim(),
    type: EVENT_TYPE.CREATED,
    from: null,
    to: STATUS.CREATED,
    actor: normalizedCustomer.name,
    module: MODULE.CUSTOMER,
    timestamp,
    traceId: ctx.traceId,
    id: ctx.eventId,
  });

  const order = {
    code: code.trim(),
    restaurantId: restaurant.id,
    branch: restaurant.branch,
    customer: normalizedCustomer,
    items,
    subtotalCents: totals.subtotalCents,
    totalCents: totals.totalCents,
    status: STATUS.CREATED,
    posStatus: POS_STATUS.DRAFT,
    driverId: null,
    createdAt: event.timestamp,
    updatedAt: event.timestamp,
  };

  return { order, event };
}

function closePayment(order, ctx = {}) {
  if (
    !order ||
    typeof order !== 'object' ||
    order.status !== STATUS.DELIVERED ||
    order.posStatus !== POS_STATUS.DRAFT
  ) {
    throw new DomainError(ERROR_CODES.PAYMENT_NOT_ALLOWED);
  }

  const {
    actor = 'POS',
    module = MODULE.POS,
    now = nowIso(),
    traceId,
    eventId,
  } = ctx;

  const event = buildEvent({
    orderId: order.code,
    type: EVENT_TYPE.PAYMENT_CLOSED,
    from: null,
    to: null,
    actor,
    module,
    timestamp: now,
    traceId,
    id: eventId,
  });

  return {
    order: {
      ...order,
      posStatus: POS_STATUS.PAID,
      updatedAt: event.timestamp,
    },
    event,
  };
}

module.exports = { createOrder, closePayment, normalizeCustomer };
