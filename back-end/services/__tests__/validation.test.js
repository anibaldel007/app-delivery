'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseCreateOrder,
  parseTransition,
  parseDispatch,
  parsePayment,
  parseOrderFilters,
  parseEventFilters,
  parseProductFilters,
  parseDriverFilters,
  parseRestaurantFilters,
} = require('../validation');

function throwsError(fn, code, statusCode) {
  assert.throws(fn, (error) => {
    assert.equal(error.code, code);
    if (statusCode !== undefined) assert.equal(error.statusCode, statusCode);
    return true;
  });
}

function validCreateBody(extra = {}) {
  return {
    restaurantId: 'rest_01',
    customer: {
      name: 'María González',
      phone: '555 010 2020',
      address: 'Colima 145, Roma Norte',
    },
    selection: [{ productId: 'p2', quantity: 2 }],
    ...extra,
  };
}

test('parseCreateOrder normaliza el body y usa customer.name como actor', () => {
  const parsed = parseCreateOrder(validCreateBody());

  assert.deepEqual(parsed, {
    restaurantId: 'rest_01',
    customer: {
      name: 'María González',
      phone: '555 010 2020',
      address: 'Colima 145, Roma Norte',
    },
    selection: [{ productId: 'p2', quantity: 2 }],
    actor: 'María González',
  });
});

test('parseCreateOrder recorta espacios y respeta el actor explícito', () => {
  const parsed = parseCreateOrder(
    validCreateBody({
      restaurantId: '  rest_01  ',
      customer: { name: ' Ana ', phone: ' 555 ', address: ' Calle 1 ' },
      actor: '  POS  ',
    }),
  );

  assert.equal(parsed.restaurantId, 'rest_01');
  assert.equal(parsed.customer.name, 'Ana');
  assert.equal(parsed.actor, 'POS');
});

test('parseCreateOrder rechaza claves prohibidas en el body', () => {
  for (const key of ['code', 'status', 'posStatus', 'items', '_id', 'totalCents']) {
    throwsError(
      () => parseCreateOrder(validCreateBody({ [key]: 'x' })),
      'INVALID_PAYLOAD',
      400,
    );
  }
});

test('parseCreateOrder rechaza un restaurantId ausente o vacío', () => {
  throwsError(
    () => parseCreateOrder({ ...validCreateBody(), restaurantId: undefined }),
    'INVALID_PAYLOAD',
    400,
  );
  throwsError(() => parseCreateOrder(validCreateBody({ restaurantId: '   ' })), 'INVALID_PAYLOAD');
});

test('parseCreateOrder exige los datos del cliente', () => {
  for (const customer of [
    undefined,
    {},
    { name: 'Ana', phone: '', address: 'Calle 1' },
    { name: 'Ana', phone: '555' },
  ]) {
    throwsError(
      () => parseCreateOrder({ ...validCreateBody(), customer }),
      'CUSTOMER_DATA_REQUIRED',
      400,
    );
  }
});

test('parseCreateOrder rechaza una selección vacía', () => {
  throwsError(
    () => parseCreateOrder(validCreateBody({ selection: [] })),
    'EMPTY_ORDER',
    400,
  );
  throwsError(
    () => parseCreateOrder(validCreateBody({ selection: undefined })),
    'EMPTY_ORDER',
  );
});

test('parseCreateOrder rechaza cantidades inválidas', () => {
  for (const quantity of [0, -1, 1.5, '2', null]) {
    throwsError(
      () => parseCreateOrder(validCreateBody({ selection: [{ productId: 'p2', quantity }] })),
      'INVALID_QUANTITY',
      400,
    );
  }
});

test('parseCreateOrder rechaza productos repetidos', () => {
  throwsError(
    () =>
      parseCreateOrder(
        validCreateBody({
          selection: [
            { productId: 'p2', quantity: 1 },
            { productId: 'p2', quantity: 2 },
          ],
        }),
      ),
    'DUPLICATE_ITEM',
    400,
  );
});

test('parseCreateOrder rechaza un productId que no es texto', () => {
  throwsError(
    () => parseCreateOrder(validCreateBody({ selection: [{ productId: 2, quantity: 1 }] })),
    'INVALID_PAYLOAD',
    400,
  );
});

test('parseTransition usa pos/POS por defecto', () => {
  assert.deepEqual(parseTransition({ to: 'confirmed' }), {
    to: 'confirmed',
    module: 'pos',
    actor: 'POS',
    driverId: null,
  });
});

test('parseTransition deriva el actor del módulo', () => {
  assert.equal(parseTransition({ to: 'cancelled', module: 'customer' }).actor, 'Cliente');
  assert.equal(parseTransition({ to: 'cancelled', module: 'driver' }).actor, 'Driver');
  assert.equal(
    parseTransition({ to: 'cancelled', module: 'system', actor: 'Sistema' }).actor,
    'Sistema',
  );
});

test('parseTransition rechaza destinos que no son estados operativos', () => {
  for (const to of ['paid', 'draft', 'cancel', 'inventado', undefined]) {
    throwsError(() => parseTransition({ to }), 'INVALID_PAYLOAD', 400);
  }
});

test('parseTransition rechaza módulos inválidos', () => {
  throwsError(
    () => parseTransition({ to: 'confirmed', module: 'admin' }),
    'INVALID_PAYLOAD',
    400,
  );
});

test('parseTransition rechaza out_for_delivery con DISPATCH_REQUIRED', () => {
  throwsError(
    () => parseTransition({ to: 'out_for_delivery', driverId: 'driver_01' }),
    'DISPATCH_REQUIRED',
    409,
  );
});

test('parseTransition exige driverId solo para delivered', () => {
  throwsError(
    () => parseTransition({ to: 'delivered', module: 'driver' }),
    'INVALID_PAYLOAD',
    400,
  );
  assert.deepEqual(
    parseTransition({ to: 'delivered', module: 'driver', driverId: 'driver_01' }),
    { to: 'delivered', module: 'driver', actor: 'Driver', driverId: 'driver_01' },
  );
  throwsError(
    () => parseTransition({ to: 'confirmed', driverId: 'driver_01' }),
    'INVALID_PAYLOAD',
    400,
  );
});

test('parseTransition rechaza claves prohibidas', () => {
  throwsError(() => parseTransition({ to: 'confirmed', status: 'ready' }), 'INVALID_PAYLOAD');
});

test('parseDispatch exige driverId y normaliza módulo y actor', () => {
  assert.deepEqual(parseDispatch({ driverId: 'driver_01' }), {
    driverId: 'driver_01',
    module: 'pos',
    actor: 'POS',
  });
  assert.deepEqual(parseDispatch({ driverId: 'driver_01', module: 'driver' }), {
    driverId: 'driver_01',
    module: 'driver',
    actor: 'Driver',
  });
});

test('parseDispatch rechaza driverId ausente y módulo inválido', () => {
  throwsError(() => parseDispatch({}), 'INVALID_PAYLOAD', 400);
  throwsError(
    () => parseDispatch({ driverId: 'driver_01', module: 'admin' }),
    'INVALID_PAYLOAD',
    400,
  );
});

test('parsePayment normaliza módulo y actor', () => {
  assert.deepEqual(parsePayment({}), { module: 'pos', actor: 'POS' });
  assert.deepEqual(parsePayment({ module: 'pos', actor: 'Caja 1' }), {
    module: 'pos',
    actor: 'Caja 1',
  });
});

test('parsePayment deja pasar el módulo para que el servicio decida', () => {
  assert.deepEqual(parsePayment({ module: 'customer' }), {
    module: 'customer',
    actor: 'Cliente',
  });
});

test('parseOrderFilters usa límites por defecto y acepta filtros válidos', () => {
  assert.deepEqual(parseOrderFilters({}), { filter: {}, limit: 100 });
  assert.deepEqual(
    parseOrderFilters({
      status: 'ready',
      posStatus: 'draft',
      driverId: 'driver_01',
      restaurantId: 'rest_01',
      limit: '200',
    }),
    {
      filter: {
        status: 'ready',
        posStatus: 'draft',
        driverId: 'driver_01',
        restaurantId: 'rest_01',
      },
      limit: 200,
    },
  );
});

test('parseOrderFilters rechaza enums inválidos y límites fuera de rango', () => {
  throwsError(() => parseOrderFilters({ status: 'inventado' }), 'INVALID_PAYLOAD', 400);
  throwsError(() => parseOrderFilters({ posStatus: 'inventado' }), 'INVALID_PAYLOAD');
  for (const limit of ['0', '201', '1.5', 'abc', '-1']) {
    throwsError(() => parseOrderFilters({ limit }), 'INVALID_PAYLOAD', 400);
  }
});

test('parseEventFilters usa 200 por defecto y acepta 500', () => {
  assert.deepEqual(parseEventFilters({}), { filter: {}, limit: 200 });
  assert.deepEqual(
    parseEventFilters({
      orderId: 'DOS-1041',
      type: 'status_changed',
      module: 'pos',
      traceId: 'trace_x',
      limit: '500',
    }),
    {
      filter: {
        orderId: 'DOS-1041',
        type: 'status_changed',
        module: 'pos',
        traceId: 'trace_x',
      },
      limit: 500,
    },
  );
});

test('parseEventFilters rechaza enums inválidos y límites fuera de rango', () => {
  throwsError(() => parseEventFilters({ type: 'inventado' }), 'INVALID_PAYLOAD', 400);
  throwsError(() => parseEventFilters({ module: 'inventado' }), 'INVALID_PAYLOAD');
  for (const limit of ['0', '501', 'dos']) {
    throwsError(() => parseEventFilters({ limit }), 'INVALID_PAYLOAD', 400);
  }
});

test('parseProductFilters valida categoría y booleanos', () => {
  assert.deepEqual(parseProductFilters({}), { filter: {} });
  assert.deepEqual(
    parseProductFilters({ category: 'Bebidas', available: 'false', restaurantId: 'rest_01' }),
    { filter: { category: 'Bebidas', available: false, restaurantId: 'rest_01' } },
  );
  throwsError(() => parseProductFilters({ category: 'Inventada' }), 'INVALID_PAYLOAD', 400);
  for (const available of ['1', 'yes', '', 'TRUE']) {
    throwsError(() => parseProductFilters({ available }), 'INVALID_PAYLOAD', 400);
  }
});

test('parseDriverFilters valida active y restaurantId', () => {
  assert.deepEqual(parseDriverFilters({}), { filter: {} });
  assert.deepEqual(parseDriverFilters({ active: 'true', restaurantId: 'rest_01' }), {
    filter: { active: true, restaurantId: 'rest_01' },
  });
  throwsError(() => parseDriverFilters({ active: 'no' }), 'INVALID_PAYLOAD');
});

test('parseRestaurantFilters valida active', () => {
  assert.deepEqual(parseRestaurantFilters({}), { filter: {} });
  assert.deepEqual(parseRestaurantFilters({ active: 'false' }), { filter: { active: false } });
  throwsError(() => parseRestaurantFilters({ active: '0' }), 'INVALID_PAYLOAD');
});

test('los filtros rechazan valores de query repetidos (arrays)', () => {
  throwsError(() => parseOrderFilters({ status: ['ready', 'created'] }), 'INVALID_PAYLOAD');
  throwsError(() => parseProductFilters({ available: ['true'] }), 'INVALID_PAYLOAD');
});
