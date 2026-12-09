'use strict';

const {
  EVENT_TYPE,
  POS_STATUS,
  STATUS,
  STATUS_LABELS,
  TRANSITIONS,
} = require('./constants');
const { DomainError, ERROR_CODES } = require('./errors');
const { buildEvent } = require('./events');
const { nowIso } = require('./format');

function canTransition(from, to) {
  return (
    Object.prototype.hasOwnProperty.call(TRANSITIONS, from) &&
    TRANSITIONS[from].includes(to)
  );
}

function assertActiveDriver(driverId, drivers) {
  if (!Array.isArray(drivers) || drivers.length === 0) {
    throw new DomainError(
      ERROR_CODES.DRIVER_NOT_FOUND,
      'No se recibió una lista de repartidores válida.',
    );
  }

  const driver = drivers.find((candidate) => candidate && candidate.id === driverId);
  if (!driver) {
    throw new DomainError(
      ERROR_CODES.DRIVER_NOT_FOUND,
      'El repartidor seleccionado no existe.',
    );
  }
  if (driver.active !== true) {
    throw new DomainError(
      ERROR_CODES.DRIVER_INACTIVE,
      'El repartidor seleccionado no está activo.',
    );
  }
  return driver;
}

function applyTransition(order, to, ctx = {}) {
  if (!order || typeof order !== 'object') {
    throw new DomainError(ERROR_CODES.INVALID_TRANSITION, 'El pedido no es válido.');
  }

  if (!canTransition(order.status, to)) {
    const fromLabel = STATUS_LABELS[order.status] ?? order.status;
    const toLabel = STATUS_LABELS[to] ?? to;
    throw new DomainError(
      ERROR_CODES.INVALID_TRANSITION,
      `Transición inválida: ${fromLabel} → ${toLabel}.`,
    );
  }

  const { actor, module, drivers, driverId, now = nowIso(), traceId, eventId } = ctx;
  let nextDriverId = order.driverId ?? null;

  if (to === STATUS.OUT_FOR_DELIVERY) {
    const targetDriverId = driverId ?? order.driverId;
    if (!targetDriverId) {
      throw new DomainError(
        ERROR_CODES.DRIVER_REQUIRED,
        'Selecciona un repartidor antes de despachar el pedido.',
      );
    }
    if (order.driverId && driverId && order.driverId !== driverId) {
      throw new DomainError(
        ERROR_CODES.DRIVER_ALREADY_ASSIGNED,
        'El pedido ya tiene un repartidor asignado.',
      );
    }
    assertActiveDriver(targetDriverId, drivers);
    nextDriverId = targetDriverId;
  }

  if (to === STATUS.DELIVERED) {
    if (!order.driverId) {
      throw new DomainError(
        ERROR_CODES.DRIVER_NOT_ASSIGNED,
        'El pedido no tiene un repartidor asignado.',
      );
    }
    if (!driverId || driverId !== order.driverId) {
      throw new DomainError(
        ERROR_CODES.DRIVER_MISMATCH,
        'Solo el repartidor asignado puede marcar la entrega.',
      );
    }
    assertActiveDriver(order.driverId, drivers);
    nextDriverId = order.driverId;
  }

  const event = buildEvent({
    orderId: order.code,
    type: EVENT_TYPE.STATUS_CHANGED,
    from: order.status,
    to,
    actor,
    module,
    timestamp: now,
    traceId,
    id: eventId,
    driverId:
      to === STATUS.OUT_FOR_DELIVERY || to === STATUS.DELIVERED ? nextDriverId : null,
  });

  const nextOrder = {
    ...order,
    status: to,
    posStatus:
      to === STATUS.CANCELLED && order.posStatus === POS_STATUS.DRAFT
        ? POS_STATUS.CANCEL
        : order.posStatus,
    driverId: nextDriverId,
    updatedAt: event.timestamp,
  };

  return { order: nextOrder, event };
}

module.exports = { applyTransition, canTransition, assertActiveDriver };
