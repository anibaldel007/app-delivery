'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  Restaurant,
  Product,
  Driver,
  Order,
  OrderEvent,
  User,
} = require('..');

function errorsFor(Model, data) {
  const error = new Model(data).validateSync();
  return error ? error.errors : {};
}

function findIndex(schema, fields) {
  return schema
    .indexes()
    .find(([indexFields]) => JSON.stringify(indexFields) === JSON.stringify(fields));
}

function validRestaurant() {
  return {
    _id: 'rest_01',
    name: 'La Milpa',
    branch: 'Roma Norte',
    city: 'CDMX',
    initials: 'LM',
    currency: 'BOB',
    timeZone: 'America/La_Paz',
    active: true,
  };
}

function validProduct() {
  return {
    _id: 'p2',
    restaurantId: 'rest_01',
    name: 'Tacos de birria',
    description: 'Tres tacos, consomé y salsa de la casa',
    category: 'Platos fuertes',
    priceCents: 14500,
    photo: 1,
    available: true,
  };
}

function validDriver() {
  return {
    _id: 'driver_01',
    restaurantId: 'rest_01',
    name: 'Luis',
    active: true,
  };
}

function validOrder() {
  return {
    code: 'DOS-1041',
    restaurantId: 'rest_01',
    branch: 'Roma Norte',
    customer: {
      name: 'María González',
      phone: '555 010 2020',
      address: 'Colima 145, Roma Norte',
    },
    items: [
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
    ],
    subtotalCents: 32500,
    totalCents: 32500,
    status: 'created',
    posStatus: 'draft',
    driverId: null,
    createdAt: new Date('2026-12-08T17:42:00.000Z'),
    updatedAt: new Date('2026-12-08T17:42:00.000Z'),
  };
}

function validEvent() {
  return {
    _id: '00000000-0000-4000-8000-000000001041',
    orderId: 'DOS-1041',
    type: 'seed',
    label: 'Nuevo',
    from: null,
    to: 'created',
    actor: 'Sistema',
    module: 'customer',
    timestamp: new Date('2026-12-08T17:42:00.000Z'),
    traceId: 'trace_00000000-0000-4000-8000-000000001041',
    driverId: null,
  };
}

test('Restaurant valida un documento completo', () => {
  assert.deepEqual(errorsFor(Restaurant, validRestaurant()), {});
});

test('Restaurant rechaza moneda e iniciales inválidas', () => {
  const errors = errorsFor(Restaurant, {
    ...validRestaurant(),
    currency: 'USD',
    initials: 'LARGO',
  });
  assert.ok(errors.currency);
  assert.ok(errors.initials);
});

test('Product valida un documento completo', () => {
  assert.deepEqual(errorsFor(Product, validProduct()), {});
});

test('Product rechaza categoría y precio no válidos', () => {
  const byCategory = errorsFor(Product, { ...validProduct(), category: 'Sopas' });
  assert.ok(byCategory.category);

  const byPrice = errorsFor(Product, { ...validProduct(), priceCents: 14500.5 });
  assert.ok(byPrice.priceCents);

  const byPhoto = errorsFor(Product, { ...validProduct(), photo: 1.2 });
  assert.ok(byPhoto.photo);
});

test('Product declara el índice restaurantId + category', () => {
  assert.ok(findIndex(Product.schema, { restaurantId: 1, category: 1 }));
});

test('Driver valida y aplica active por defecto', () => {
  const driver = new Driver({
    _id: 'driver_01',
    restaurantId: 'rest_01',
    name: 'Luis',
  });
  assert.deepEqual(errorsFor(Driver, driver.toObject()), {});
  assert.equal(driver.active, true);
  assert.equal(driver.phone, null);
});

test('Driver acepta teléfono opcional con trim', () => {
  const driver = new Driver({
    ...validDriver(),
    phone: '  +52 55 5555 0101  ',
  });
  assert.deepEqual(errorsFor(Driver, driver.toObject()), {});
  assert.equal(driver.phone, '+52 55 5555 0101');
});

test('Driver declara el índice restaurantId + active', () => {
  assert.ok(findIndex(Driver.schema, { restaurantId: 1, active: 1 }));
});

test('Order valida un documento completo', () => {
  assert.deepEqual(errorsFor(Order, validOrder()), {});
});

test('Order exige al menos un ítem', () => {
  assert.ok(errorsFor(Order, { ...validOrder(), items: [] }).items);
});

test('Order rechaza status y posStatus desconocidos', () => {
  assert.ok(errorsFor(Order, { ...validOrder(), status: 'en_camino' }).status);
  assert.ok(errorsFor(Order, { ...validOrder(), posStatus: 'closed' }).posStatus);
});

test('Order rechaza importes y cantidades no enteras', () => {
  assert.ok(errorsFor(Order, { ...validOrder(), totalCents: 32500.5 }).totalCents);

  const items = [{ ...validOrder().items[0], quantity: 1.5 }];
  const itemErrors = errorsFor(Order, { ...validOrder(), items });
  assert.ok(itemErrors['items.0.quantity']);
});

test('Order rechaza códigos fuera del patrón DOS-####', () => {
  assert.ok(errorsFor(Order, { ...validOrder(), code: '1041' }).code);
  assert.ok(errorsFor(Order, { ...validOrder(), code: 'DOS-12' }).code);
});

test('Order declara los índices esperados', () => {
  const codeIndex = findIndex(Order.schema, { code: 1 });
  assert.ok(codeIndex);
  assert.equal(codeIndex[1]?.unique, true);

  assert.ok(findIndex(Order.schema, { status: 1, updatedAt: -1 }));
  assert.ok(findIndex(Order.schema, { driverId: 1, status: 1 }));
  assert.ok(findIndex(Order.schema, { posStatus: 1 }));
});

test('OrderItem no genera _id', () => {
  const order = new Order(validOrder());
  assert.equal(order.items[0]._id, undefined);
});

test('OrderEvent valida un documento completo', () => {
  assert.deepEqual(errorsFor(OrderEvent, validEvent()), {});
});

test('OrderEvent acepta from y to nulos', () => {
  const event = new OrderEvent({ ...validEvent(), from: null, to: null });
  assert.deepEqual(errorsFor(OrderEvent, event.toObject()), {});
});

test('OrderEvent rechaza type, module y estados inválidos', () => {
  assert.ok(errorsFor(OrderEvent, { ...validEvent(), type: 'otro' }).type);
  assert.ok(errorsFor(OrderEvent, { ...validEvent(), module: 'otro' }).module);
  assert.ok(errorsFor(OrderEvent, { ...validEvent(), from: 'otro' }).from);
  assert.ok(errorsFor(OrderEvent, { ...validEvent(), to: 'otro' }).to);
});

test('OrderEvent exige traceId', () => {
  assert.ok(errorsFor(OrderEvent, { ...validEvent(), traceId: undefined }).traceId);
});

test('OrderEvent declara los índices esperados', () => {
  assert.ok(findIndex(OrderEvent.schema, { orderId: 1, timestamp: 1 }));

  const traceIndex = findIndex(OrderEvent.schema, { traceId: 1 });
  assert.ok(traceIndex);
  assert.equal(traceIndex[1]?.unique, true);
});

test('Los seis esquemas usan versionKey: false', () => {
  for (const Model of [Restaurant, Product, Driver, Order, OrderEvent, User]) {
    assert.equal(Model.schema.options.versionKey, false);
  }
});
