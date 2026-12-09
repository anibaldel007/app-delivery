'use strict';

const { randomUUID } = require('node:crypto');
const {
  EVENT_TYPE,
  EVENT_TYPES,
  MODULES,
  STATUS_LABELS,
  STATUSES,
} = require('./constants');
const { DomainError, ERROR_CODES } = require('./errors');
const { assertIsoTimestamp, makeTraceId, nowIso } = require('./format');

const EVENT_LABELS = Object.freeze({
  [EVENT_TYPE.CREATED]: 'Pedido creado',
  [EVENT_TYPE.PAYMENT_CLOSED]: 'Cerrado y pagado',
});

function labelFor(type, to) {
  if (type === EVENT_TYPE.STATUS_CHANGED || type === EVENT_TYPE.SEED) {
    return STATUS_LABELS[to] ?? 'Cambio de estado';
  }
  return EVENT_LABELS[type] ?? 'Evento';
}

function assertStatusOrNull(value, field) {
  if (value === null || value === undefined) return null;
  if (!STATUSES.includes(value)) {
    throw new DomainError(
      ERROR_CODES.INVALID_EVENT_CONTEXT,
      `${field} no es un estado operativo válido.`,
    );
  }
  return value;
}

function buildEvent(input = {}) {
  const {
    orderId,
    type,
    actor,
    module,
    from = null,
    to = null,
    label,
    timestamp,
    traceId,
    driverId = null,
    id,
  } = input;

  if (typeof orderId !== 'string' || !orderId.trim()) {
    throw new DomainError(ERROR_CODES.INVALID_EVENT_CONTEXT, 'orderId es obligatorio.');
  }
  if (!EVENT_TYPES.includes(type)) {
    throw new DomainError(
      ERROR_CODES.INVALID_EVENT_CONTEXT,
      `El tipo de evento ${String(type)} no es válido.`,
    );
  }
  if (typeof actor !== 'string' || !actor.trim()) {
    throw new DomainError(ERROR_CODES.INVALID_EVENT_CONTEXT, 'actor es obligatorio.');
  }
  if (!MODULES.includes(module)) {
    throw new DomainError(
      ERROR_CODES.INVALID_EVENT_CONTEXT,
      `El módulo ${String(module)} no es válido.`,
    );
  }

  const eventTimestamp = assertIsoTimestamp(timestamp === undefined ? nowIso() : timestamp);
  const fromStatus = assertStatusOrNull(from, 'from');
  const toStatus = assertStatusOrNull(to, 'to');
  const eventTraceId =
    typeof traceId === 'string' && traceId.trim() ? traceId.trim() : makeTraceId();

  return {
    id: id === undefined ? randomUUID() : id,
    orderId: orderId.trim(),
    type,
    label: label === undefined ? labelFor(type, toStatus) : label,
    from: fromStatus,
    to: toStatus,
    actor: actor.trim(),
    module,
    timestamp: eventTimestamp,
    traceId: eventTraceId,
    driverId: driverId === undefined ? null : driverId,
  };
}

module.exports = { EVENT_LABELS, buildEvent, labelFor };
