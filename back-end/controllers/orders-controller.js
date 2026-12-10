'use strict';

const repositories = require('../services/repositories');
const ordersService = require('../services/orders-service');
const {
  parseCreateOrder,
  parseTransition,
  parseDispatch,
  parsePayment,
  parseOrderFilters,
} = require('../services/validation');
const { serializeOrder, serializeEvent } = require('../services/serializers');

const repos = repositories;

async function list(req, res) {
  const { filter, limit } = parseOrderFilters(req.query);
  const orders = await ordersService.listOrders({ filter, limit }, { repos });
  return res.json(orders.map(serializeOrder));
}

async function create(req, res) {
  const payload = parseCreateOrder(req.body);
  const { order, event } = await ordersService.createOrderFromPayload(payload, {
    repos,
    traceId: req.traceId,
  });

  return res
    .status(201)
    .set('Location', `/api/orders/${order.code}`)
    .json({ order: serializeOrder(order), event: serializeEvent(event) });
}

async function transition(req, res) {
  const payload = parseTransition(req.body);
  const { order, event } = await ordersService.transitionOrder(
    { code: req.params.code, ...payload },
    { repos, traceId: req.traceId },
  );

  return res.json({ order: serializeOrder(order), event: serializeEvent(event) });
}

async function dispatch(req, res) {
  const payload = parseDispatch(req.body);
  const { order, event } = await ordersService.dispatchOrder(
    { code: req.params.code, ...payload },
    { repos, traceId: req.traceId },
  );

  return res.json({ order: serializeOrder(order), event: serializeEvent(event) });
}

async function payment(req, res) {
  const payload = parsePayment(req.body);
  const { order, event } = await ordersService.closeOrderPayment(
    { code: req.params.code, ...payload },
    { repos, traceId: req.traceId },
  );

  return res.json({ order: serializeOrder(order), event: serializeEvent(event) });
}

module.exports = { list, create, transition, dispatch, payment };
