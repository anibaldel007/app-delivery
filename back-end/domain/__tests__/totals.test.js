'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ERROR_CODES } = require('../errors');
const { buildOrderItems, orderTotals } = require('../totals');
const { catalog, items } = require('./fixtures');
const { deepFreeze, throwsCode } = require('./helpers');

test('construye snapshots con nombre y precio del catálogo', () => {
  const built = buildOrderItems(
    [
      { productId: 'p2', quantity: 2 },
      { productId: 'p5', quantity: 1 },
    ],
    catalog,
  );

  assert.deepEqual(built, [
    {
      productId: 'p2',
      name: 'Tacos de birria',
      unitPriceCents: 14500,
      quantity: 2,
      lineTotalCents: 29000,
    },
    {
      productId: 'p5',
      name: 'Agua de jamaica',
      unitPriceCents: 3500,
      quantity: 1,
      lineTotalCents: 3500,
    },
  ]);
});

test('un cambio posterior del catálogo no altera el snapshot', () => {
  const mutableCatalog = catalog.map((product) => ({ ...product }));
  const built = buildOrderItems([{ productId: 'p2', quantity: 2 }], mutableCatalog);

  mutableCatalog.find((product) => product.id === 'p2').priceCents = 99999;

  assert.equal(built[0].unitPriceCents, 14500);
  assert.equal(built[0].lineTotalCents, 29000);
  assert.equal(orderTotals(built).totalCents, 29000);
});

test('calcula subtotal y total en centavos enteros', () => {
  const totals = orderTotals(items);
  assert.deepEqual(totals, { subtotalCents: 32500, totalCents: 32500 });
});

test('rechaza una selección vacía o ausente', () => {
  for (const value of [[], null, undefined, 'p2']) {
    throwsCode(() => buildOrderItems(value, catalog), ERROR_CODES.EMPTY_ORDER);
  }
});

test('rechaza un catálogo ausente', () => {
  throwsCode(
    () => buildOrderItems([{ productId: 'p2', quantity: 1 }], null),
    ERROR_CODES.PRODUCT_NOT_FOUND,
  );
});

test('rechaza cantidades no enteras o menores que 1', () => {
  for (const quantity of [0, -1, 1.5, '2', null, undefined]) {
    throwsCode(
      () => buildOrderItems([{ productId: 'p2', quantity }], catalog),
      ERROR_CODES.INVALID_QUANTITY,
    );
  }
});

test('rechaza productos repetidos', () => {
  throwsCode(
    () =>
      buildOrderItems(
        [
          { productId: 'p2', quantity: 1 },
          { productId: 'p2', quantity: 2 },
        ],
        catalog,
      ),
    ERROR_CODES.DUPLICATE_ITEM,
  );
});

test('rechaza productos inexistentes', () => {
  throwsCode(
    () => buildOrderItems([{ productId: 'p99', quantity: 1 }], catalog),
    ERROR_CODES.PRODUCT_NOT_FOUND,
  );
});

test('rechaza productos sin nombre válido', () => {
  const brokenCatalog = [{ ...catalog[0], name: '' }];
  throwsCode(
    () => buildOrderItems([{ productId: 'p2', quantity: 1 }], brokenCatalog),
    ERROR_CODES.PRODUCT_NOT_FOUND,
  );
});

test('rechaza productos no disponibles', () => {
  throwsCode(
    () => buildOrderItems([{ productId: 'p13', quantity: 1 }], catalog),
    ERROR_CODES.PRODUCT_UNAVAILABLE,
  );
});

test('rechaza precios que no son centavos enteros', () => {
  const brokenCatalog = [{ ...catalog[0], priceCents: 145.5 }];
  throwsCode(
    () => buildOrderItems([{ productId: 'p2', quantity: 1 }], brokenCatalog),
    ERROR_CODES.INVALID_AMOUNT,
  );
});

test('orderTotals rechaza listas vacías o inválidas', () => {
  for (const value of [[], null, undefined, {}]) {
    throwsCode(() => orderTotals(value), ERROR_CODES.EMPTY_ORDER);
  }
});

test('orderTotals detecta una línea manipulada', () => {
  const tampered = [{ ...items[0], lineTotalCents: 1 }];
  throwsCode(() => orderTotals(tampered), ERROR_CODES.INVALID_AMOUNT);
});

test('no muta la selección ni el catálogo', () => {
  const selection = deepFreeze([
    { productId: 'p2', quantity: 2 },
    { productId: 'p5', quantity: 1 },
  ]);
  const frozenCatalog = deepFreeze(catalog.map((product) => ({ ...product })));

  const built = buildOrderItems(selection, frozenCatalog);
  assert.equal(built.length, 2);
  assert.equal(orderTotals(built).totalCents, 32500);
});
