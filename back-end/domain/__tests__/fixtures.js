'use strict';

const restaurant = Object.freeze({
  id: 'rest_01',
  name: 'La Milpa',
  branch: 'Roma Norte',
  city: 'CDMX',
  initials: 'LM',
  currency: 'BOB',
  timeZone: 'America/La_Paz',
  active: true,
});

const catalog = Object.freeze([
  Object.freeze({
    id: 'p2',
    restaurantId: 'rest_01',
    name: 'Tacos de birria',
    description: 'Tres tacos, consomé y salsa de la casa',
    category: 'Platos fuertes',
    priceCents: 14500,
    photo: 1,
    available: true,
  }),
  Object.freeze({
    id: 'p5',
    restaurantId: 'rest_01',
    name: 'Agua de jamaica',
    description: 'Natural y refrescante · 500 ml',
    category: 'Bebidas',
    priceCents: 3500,
    photo: 4,
    available: true,
  }),
  Object.freeze({
    id: 'p6',
    restaurantId: 'rest_01',
    name: 'Churros con chocolate',
    description: 'Crujientes, con azúcar y canela',
    category: 'Postres',
    priceCents: 6500,
    photo: 5,
    available: true,
  }),
  Object.freeze({
    id: 'p13',
    restaurantId: 'rest_01',
    name: 'Producto agotado',
    description: 'No disponible para la venta',
    category: 'Entradas',
    priceCents: 1000,
    photo: 0,
    available: false,
  }),
]);

const drivers = Object.freeze([
  Object.freeze({ id: 'driver_01', restaurantId: 'rest_01', name: 'Luis', active: true }),
  Object.freeze({ id: 'driver_02', restaurantId: 'rest_01', name: 'Ana', active: true }),
  Object.freeze({ id: 'driver_03', restaurantId: 'rest_01', name: 'Inactivo', active: false }),
]);

const items = Object.freeze([
  Object.freeze({
    productId: 'p2',
    name: 'Tacos de birria',
    unitPriceCents: 14500,
    quantity: 2,
    lineTotalCents: 29000,
  }),
  Object.freeze({
    productId: 'p5',
    name: 'Agua de jamaica',
    unitPriceCents: 3500,
    quantity: 1,
    lineTotalCents: 3500,
  }),
]);

function baseOrder(overrides = {}) {
  return {
    code: 'DOS-1041',
    restaurantId: 'rest_01',
    branch: 'Roma Norte',
    customer: {
      name: 'María González',
      phone: '555 010 2020',
      address: 'Colima 145, Roma Norte',
    },
    items: items.map((item) => ({ ...item })),
    subtotalCents: 32500,
    totalCents: 32500,
    status: 'created',
    posStatus: 'draft',
    driverId: null,
    createdAt: '2026-12-08T17:42:00.000Z',
    updatedAt: '2026-12-08T17:42:00.000Z',
    ...overrides,
  };
}

const NOW = '2026-12-08T18:00:00.000Z';
const TRACE = 'trace_00000000-0000-4000-8000-000000000000';
const EVENT_ID = 'event-0001';

module.exports = {
  restaurant,
  catalog,
  drivers,
  items,
  baseOrder,
  NOW,
  TRACE,
  EVENT_ID,
};
