'use strict';

const ERROR_DEFINITIONS = Object.freeze({
  INVALID_TRANSITION: {
    statusCode: 409,
    message: 'La transición solicitada no está permitida.',
  },
  INVALID_EVENT_CONTEXT: {
    statusCode: 400,
    message: 'El contexto del evento no es válido.',
  },
  INVALID_ORDER_CODE: {
    statusCode: 400,
    message: 'El código de pedido debe cumplir el formato DOS-####.',
  },
  INVALID_RESTAURANT: {
    statusCode: 400,
    message: 'El restaurante del pedido no es válido.',
  },
  DRIVER_REQUIRED: {
    statusCode: 409,
    message: 'Selecciona un repartidor antes de despachar el pedido.',
  },
  DRIVER_NOT_FOUND: {
    statusCode: 409,
    message: 'El repartidor no existe.',
  },
  DRIVER_INACTIVE: {
    statusCode: 409,
    message: 'El repartidor no está activo.',
  },
  DRIVER_ALREADY_ASSIGNED: {
    statusCode: 409,
    message: 'El pedido ya tiene otro repartidor asignado.',
  },
  DRIVER_NOT_ASSIGNED: {
    statusCode: 409,
    message: 'El pedido no tiene un repartidor asignado.',
  },
  DRIVER_MISMATCH: {
    statusCode: 409,
    message: 'Solo el repartidor asignado puede marcar la entrega.',
  },
  PAYMENT_NOT_ALLOWED: {
    statusCode: 409,
    message: 'Solo se pueden cobrar pedidos entregados y pendientes de pago.',
  },
  CUSTOMER_DATA_REQUIRED: {
    statusCode: 400,
    message: 'Nombre, teléfono y dirección del cliente son obligatorios.',
  },
  EMPTY_ORDER: {
    statusCode: 400,
    message: 'El pedido debe incluir al menos un producto.',
  },
  INVALID_QUANTITY: {
    statusCode: 400,
    message: 'La cantidad debe ser un entero mayor o igual a 1.',
  },
  DUPLICATE_ITEM: {
    statusCode: 400,
    message: 'El pedido no puede repetir el mismo producto.',
  },
  PRODUCT_NOT_FOUND: {
    statusCode: 400,
    message: 'El producto solicitado no existe en el catálogo.',
  },
  PRODUCT_UNAVAILABLE: {
    statusCode: 409,
    message: 'El producto solicitado no está disponible.',
  },
  INVALID_AMOUNT: {
    statusCode: 400,
    message: 'El importe debe ser un entero de centavos no negativo.',
  },
});

const ERROR_CODES = Object.freeze(
  Object.fromEntries(Object.keys(ERROR_DEFINITIONS).map((code) => [code, code])),
);

class DomainError extends Error {
  constructor(code, message) {
    const definition = ERROR_DEFINITIONS[code];
    if (!definition) throw new Error(`Código de error de dominio desconocido: ${code}`);

    super(message === undefined ? definition.message : message);
    this.name = 'DomainError';
    this.code = code;
    this.statusCode = definition.statusCode;
  }
}

module.exports = { DomainError, ERROR_CODES, ERROR_DEFINITIONS };
