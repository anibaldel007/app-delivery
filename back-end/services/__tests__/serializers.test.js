'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  serializeOrder,
  serializeEvent,
  serializeProduct,
  serializeDriver,
  serializeUser,
  serializeRestaurant,
} = require('../serializers');

const CREATED_AT = new Date('2026-12-08T17:54:00.000Z');

function rawOrder() {
  return {
    _id: 'mongo-object-id',
    code: 'DOS-1044',
    restaurantId: 'rest_01',
    branch: 'Roma Norte',
    customer: {
      name: 'Diego Ramírez',
      phone: '555 010 2020',
      address: 'Orizaba 120, Roma Norte',
    },
    items: [
      {
        productId: 'p2',
        name: 'Tacos de birria',
        unitPriceCents: 14500,
        quantity: 2,
        lineTotalCents: 29000,
        _id: 'item-id',
      },
    ],
    subtotalCents: 29000,
    totalCents: 29000,
    status: 'out_for_delivery',
    posStatus: 'draft',
    driverId: 'driver_01',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    __v: 0,
  };
}

test('serializeOrder expone el contrato y oculta _id', () => {
  const order = serializeOrder(rawOrder());

  assert.deepEqual(Object.keys(order), [
    'code',
    'restaurantId',
    'branch',
    'customer',
    'items',
    'subtotalCents',
    'totalCents',
    'status',
    'posStatus',
    'driverId',
    'createdAt',
    'updatedAt',
  ]);
  assert.equal(order._id, undefined);
  assert.equal(order.code, 'DOS-1044');
  assert.deepEqual(order.customer, {
    name: 'Diego Ramírez',
    phone: '555 010 2020',
    address: 'Orizaba 120, Roma Norte',
  });
  assert.deepEqual(order.items, [
    {
      productId: 'p2',
      name: 'Tacos de birria',
      unitPriceCents: 14500,
      quantity: 2,
      lineTotalCents: 29000,
    },
  ]);
});

test('serializeOrder convierte fechas a ISO y conserva centavos enteros', () => {
  const order = serializeOrder(rawOrder());

  assert.equal(order.createdAt, '2026-12-08T17:54:00.000Z');
  assert.equal(order.updatedAt, '2026-12-08T17:54:00.000Z');
  assert.equal(typeof order.createdAt, 'string');
  assert.equal(order.subtotalCents, 29000);
  assert.equal(order.totalCents, 29000);
  assert.equal(Number.isInteger(order.totalCents), true);
});

test('serializeOrder normaliza driverId ausente a null', () => {
  const raw = rawOrder();
  delete raw.driverId;

  assert.equal(serializeOrder(raw).driverId, null);
});

test('serializeOrder no muta el documento original', () => {
  const raw = rawOrder();
  serializeOrder(raw);

  assert.equal(raw.createdAt, CREATED_AT);
  assert.equal(raw._id, 'mongo-object-id');
});

test('serializeEvent expone _id como id y el timestamp ISO', () => {
  const event = serializeEvent({
    _id: '5f0f6c1e-6d3a-4a55-9e3a-2f0c7d8b1a20',
    orderId: 'DOS-1044',
    type: 'status_changed',
    label: 'En ruta',
    from: 'ready',
    to: 'out_for_delivery',
    actor: 'POS',
    module: 'pos',
    timestamp: CREATED_AT,
    traceId: 'trace_test',
    driverId: 'driver_01',
  });

  assert.equal(event.id, '5f0f6c1e-6d3a-4a55-9e3a-2f0c7d8b1a20');
  assert.equal(event._id, undefined);
  assert.equal(event.timestamp, '2026-12-08T17:54:00.000Z');
  assert.equal(event.type, 'status_changed');
  assert.equal(event.from, 'ready');
  assert.equal(event.to, 'out_for_delivery');
});

test('serializeEvent normaliza from, to y driverId ausentes a null', () => {
  const event = serializeEvent({
    _id: 'event-id',
    orderId: 'DOS-1041',
    type: 'created',
    label: 'Pedido creado',
    actor: 'Cliente',
    module: 'customer',
    timestamp: CREATED_AT,
    traceId: 'trace_test',
  });

  assert.equal(event.from, null);
  assert.equal(event.to, null);
  assert.equal(event.driverId, null);
});

test('serializeProduct expone _id como id sin perder centavos', () => {
  const product = serializeProduct({
    _id: 'p2',
    restaurantId: 'rest_01',
    name: 'Tacos de birria',
    description: 'Orden de tres',
    category: 'Platos fuertes',
    priceCents: 14500,
    photo: 3,
    available: true,
  });

  assert.equal(product.id, 'p2');
  assert.equal(product._id, undefined);
  assert.equal(product.priceCents, 14500);
  assert.equal(product.available, true);
});

test('serializeProduct usa descripción vacía cuando falta', () => {
  const product = serializeProduct({
    _id: 'p9',
    restaurantId: 'rest_01',
    name: 'Producto',
    category: 'Bebidas',
    priceCents: 1000,
    photo: 1,
    available: false,
  });

  assert.equal(product.description, '');
});

test('serializeDriver expone _id como id', () => {
  const driver = serializeDriver({
    _id: 'driver_01',
    restaurantId: 'rest_01',
    name: 'Luis',
    phone: '+52 55 5555 0101',
    active: true,
  });

  assert.deepEqual(driver, {
    id: 'driver_01',
    restaurantId: 'rest_01',
    name: 'Luis',
    phone: '+52 55 5555 0101',
    active: true,
  });
  assert.equal(driver._id, undefined);
  assert.equal(driver.phone, '+52 55 5555 0101');
});

test('serializeDriver normaliza un teléfono ausente a null', () => {
  const driver = serializeDriver({
    _id: 'driver_02',
    restaurantId: 'rest_01',
    name: 'Ana',
    active: false,
  });

  assert.equal(driver.phone, null);
});

test('serializeUser expone el contrato y nunca passwordHash', () => {
  const user = serializeUser({
    _id: 'user_admin',
    email: 'admin@deliveryos.test',
    passwordHash: 'scrypt$16384$8$1$c2FsdA==$a2V5',
    role: 'admin',
    active: true,
    driverId: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    __v: 0,
  });

  assert.deepEqual(user, {
    id: 'user_admin',
    email: 'admin@deliveryos.test',
    role: 'admin',
    active: true,
    driverId: null,
    createdAt: '2026-12-08T17:54:00.000Z',
    updatedAt: '2026-12-08T17:54:00.000Z',
  });
  assert.equal(user.passwordHash, undefined);
  assert.equal(user._id, undefined);
});

test('serializeUser incluye driverId de un driver y normaliza ausentes', () => {
  const driver = serializeUser({
    _id: 'user_driver_01',
    email: 'luis@deliveryos.test',
    role: 'driver',
    active: true,
    driverId: 'driver_01',
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  });
  assert.equal(driver.driverId, 'driver_01');

  const admin = serializeUser({
    _id: 'user_admin',
    email: 'admin@deliveryos.test',
    role: 'admin',
    active: true,
  });
  assert.equal(admin.driverId, null);
  assert.equal(admin.createdAt, null);
  assert.equal(admin.updatedAt, null);
});

test('serializeRestaurant expone _id como id', () => {
  const restaurant = serializeRestaurant({
    _id: 'rest_01',
    name: 'La Milpa',
    branch: 'Roma Norte',
    city: 'CDMX',
    initials: 'LM',
    currency: 'BOB',
    timeZone: 'America/La_Paz',
    active: true,
  });

  assert.equal(restaurant.id, 'rest_01');
  assert.equal(restaurant._id, undefined);
  assert.equal(restaurant.name, 'La Milpa');
  assert.equal(restaurant.currency, 'BOB');
});

test('los serializadores aceptan documentos con toObject de Mongoose', () => {
  const lean = rawOrder();
  const document = { toObject: () => lean };

  assert.equal(serializeOrder(document).code, 'DOS-1044');
});
