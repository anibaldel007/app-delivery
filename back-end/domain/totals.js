'use strict';

const { DomainError, ERROR_CODES } = require('./errors');
const { assertCents } = require('./format');

function requireProductName(product) {
  if (typeof product.name !== 'string' || !product.name.trim()) {
    throw new DomainError(ERROR_CODES.PRODUCT_NOT_FOUND, 'El producto no tiene un nombre válido.');
  }
  return product.name;
}

function buildOrderItems(selection, catalog) {
  if (!Array.isArray(selection) || selection.length === 0) {
    throw new DomainError(ERROR_CODES.EMPTY_ORDER);
  }
  if (!Array.isArray(catalog)) {
    throw new DomainError(ERROR_CODES.PRODUCT_NOT_FOUND, 'No se recibió un catálogo válido.');
  }

  const seen = new Set();

  return selection.map((entry) => {
    if (!entry || typeof entry !== 'object') {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }

    const { productId, quantity } = entry;
    if (typeof productId !== 'string' || !productId) {
      throw new DomainError(ERROR_CODES.PRODUCT_NOT_FOUND);
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }
    if (seen.has(productId)) {
      throw new DomainError(
        ERROR_CODES.DUPLICATE_ITEM,
        `El producto ${productId} está repetido en el pedido.`,
      );
    }
    seen.add(productId);

    const product = catalog.find((candidate) => candidate && candidate.id === productId);
    if (!product) {
      throw new DomainError(
        ERROR_CODES.PRODUCT_NOT_FOUND,
        `El producto ${productId} no existe en el catálogo.`,
      );
    }
    if (product.available === false) {
      throw new DomainError(
        ERROR_CODES.PRODUCT_UNAVAILABLE,
        `El producto ${product.name ?? productId} no está disponible.`,
      );
    }

    const name = requireProductName(product);
    const unitPriceCents = assertCents(product.priceCents, `El precio de ${name}`);
    const lineTotalCents = assertCents(
      unitPriceCents * quantity,
      `El total de ${name}`,
    );

    return { productId, name, unitPriceCents, quantity, lineTotalCents };
  });
}

function orderTotals(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new DomainError(ERROR_CODES.EMPTY_ORDER);
  }

  const subtotalCents = items.reduce((sum, item) => {
    if (!item || typeof item !== 'object') {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new DomainError(ERROR_CODES.INVALID_QUANTITY);
    }

    const unitPriceCents = assertCents(item.unitPriceCents, 'El precio unitario');
    const expectedLineTotal = assertCents(
      unitPriceCents * item.quantity,
      'El total de línea',
    );

    if (item.lineTotalCents !== expectedLineTotal) {
      throw new DomainError(
        ERROR_CODES.INVALID_AMOUNT,
        'El total de línea no coincide con el precio unitario y la cantidad.',
      );
    }

    return assertCents(sum + expectedLineTotal, 'El subtotal');
  }, 0);

  return { subtotalCents, totalCents: subtotalCents };
}

module.exports = { buildOrderItems, orderTotals };
