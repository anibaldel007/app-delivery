'use strict';

const { STATUS_LABELS } = require('../domain/constants');

/**
 * Reloj fijo de la demo. Ningún documento usa `Date.now()` ni `randomUUID()`,
 * de modo que el seed es determinista y reproducible.
 */
const DEMO_CLOCK = '2026-12-08T18:00:00.000Z';
const RESTAURANT_ID = 'rest_01';
const BRANCH = 'Roma Norte';
const CUSTOMER_PHONE = '555 010 2020';

const clockTime = new Date(DEMO_CLOCK).getTime();

function minutesBeforeClock(minutes) {
  return new Date(clockTime - minutes * 60000);
}

const restaurant = {
  _id: RESTAURANT_ID,
  name: 'La Milpa',
  branch: BRANCH,
  city: 'CDMX',
  initials: 'LM',
  currency: 'BOB',
  timeZone: 'America/La_Paz',
  active: true,
};

// Descripciones idénticas a front-end/src/lib/delivery-model.ts; precios en centavos.
const products = [
  {
    _id: 'p1',
    restaurantId: RESTAURANT_ID,
    name: 'Guacamole de la casa',
    description: 'Aguacate fresco, pico de gallo y totopos',
    category: 'Entradas',
    priceCents: 8500,
    photo: 0,
    available: true,
  },
  {
    _id: 'p2',
    restaurantId: RESTAURANT_ID,
    name: 'Tacos de birria',
    description: 'Tres tacos, consomé y salsa de la casa',
    category: 'Platos fuertes',
    priceCents: 14500,
    photo: 1,
    available: true,
  },
  {
    _id: 'p3',
    restaurantId: RESTAURANT_ID,
    name: 'Enchiladas rojas',
    description: 'Pollo, salsa roja, crema y queso fresco',
    category: 'Platos fuertes',
    priceCents: 13500,
    photo: 2,
    available: true,
  },
  {
    _id: 'p4',
    restaurantId: RESTAURANT_ID,
    name: 'Burrito norteño',
    description: 'Res, frijoles, arroz y guacamole',
    category: 'Para llevar',
    priceCents: 12500,
    photo: 3,
    available: true,
  },
  {
    _id: 'p5',
    restaurantId: RESTAURANT_ID,
    name: 'Agua de jamaica',
    description: 'Natural y refrescante · 500 ml',
    category: 'Bebidas',
    priceCents: 3500,
    photo: 4,
    available: true,
  },
  {
    _id: 'p6',
    restaurantId: RESTAURANT_ID,
    name: 'Churros con chocolate',
    description: 'Crujientes, con azúcar y canela',
    category: 'Postres',
    priceCents: 6500,
    photo: 5,
    available: true,
  },
  {
    _id: 'p7',
    restaurantId: RESTAURANT_ID,
    name: 'Nachos mexicanos',
    description: 'Totopos con queso y guacamole',
    category: 'Entradas',
    priceCents: 9500,
    photo: 0,
    available: true,
  },
  {
    _id: 'p8',
    restaurantId: RESTAURANT_ID,
    name: 'Tacos de carne asada',
    description: 'Tres tacos con cebolla y cilantro',
    category: 'Platos fuertes',
    priceCents: 14000,
    photo: 1,
    available: true,
  },
  {
    _id: 'p9',
    restaurantId: RESTAURANT_ID,
    name: 'Enchiladas de queso',
    description: 'Queso fundido y salsa roja',
    category: 'Platos fuertes',
    priceCents: 12000,
    photo: 2,
    available: true,
  },
  {
    _id: 'p10',
    restaurantId: RESTAURANT_ID,
    name: 'Burrito vegetariano',
    description: 'Verduras, frijoles negros y arroz',
    category: 'Para llevar',
    priceCents: 11000,
    photo: 3,
    available: true,
  },
  {
    _id: 'p11',
    restaurantId: RESTAURANT_ID,
    name: 'Agua de frutos rojos',
    description: 'Fruta natural · 500 ml',
    category: 'Bebidas',
    priceCents: 4000,
    photo: 4,
    available: true,
  },
  {
    _id: 'p12',
    restaurantId: RESTAURANT_ID,
    name: 'Churros tradicionales',
    description: 'Canela y azúcar · 4 piezas',
    category: 'Postres',
    priceCents: 5000,
    photo: 5,
    available: true,
  },
];

const driver = {
  _id: 'driver_01',
  restaurantId: RESTAURANT_ID,
  name: 'Luis',
  phone: '+52 55 5555 0101',
  active: true,
};

// Snapshot de ítems común a los cuatro pedidos demo: p2 × 2 + p5 × 1.
function buildOrderItems() {
  return [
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
  ];
}

function buildOrder({ code, status, customer, address, driverId, minutesBefore }) {
  const timestamp = minutesBeforeClock(minutesBefore);
  return {
    code,
    restaurantId: RESTAURANT_ID,
    branch: BRANCH,
    customer: { name: customer, phone: CUSTOMER_PHONE, address },
    items: buildOrderItems(),
    subtotalCents: 32500,
    totalCents: 32500,
    status,
    posStatus: 'draft',
    driverId,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

const orders = [
  buildOrder({
    code: 'DOS-1041',
    status: 'created',
    customer: 'María González',
    address: 'Colima 145, Roma Norte',
    driverId: null,
    minutesBefore: 18,
  }),
  buildOrder({
    code: 'DOS-1042',
    status: 'confirmed',
    customer: 'Carlos Mendoza',
    address: 'Durango 88, Roma Norte',
    driverId: 'driver_01',
    minutesBefore: 14,
  }),
  buildOrder({
    code: 'DOS-1043',
    status: 'ready',
    customer: 'Ana López',
    address: 'Córdoba 72, Roma Norte',
    driverId: 'driver_01',
    minutesBefore: 10,
  }),
  buildOrder({
    code: 'DOS-1044',
    status: 'out_for_delivery',
    customer: 'Diego Ramírez',
    address: 'Orizaba 120, Roma Norte',
    driverId: 'driver_01',
    minutesBefore: 6,
  }),
];

function buildEvent({ id, orderId, module, to, minutesBefore }) {
  return {
    _id: id,
    orderId,
    type: 'seed',
    label: STATUS_LABELS[to],
    from: null,
    to,
    actor: 'Sistema',
    module,
    timestamp: minutesBeforeClock(minutesBefore),
    traceId: `trace_${id}`,
    driverId: null,
  };
}

const orderEvents = [
  buildEvent({
    id: '00000000-0000-4000-8000-000000001041',
    orderId: 'DOS-1041',
    module: 'customer',
    to: 'created',
    minutesBefore: 18,
  }),
  buildEvent({
    id: '00000000-0000-4000-8000-000000001042',
    orderId: 'DOS-1042',
    module: 'pos',
    to: 'confirmed',
    minutesBefore: 14,
  }),
  buildEvent({
    id: '00000000-0000-4000-8000-000000001043',
    orderId: 'DOS-1043',
    module: 'pos',
    to: 'ready',
    minutesBefore: 10,
  }),
  buildEvent({
    id: '00000000-0000-4000-8000-000000001044',
    orderId: 'DOS-1044',
    module: 'driver',
    to: 'out_for_delivery',
    minutesBefore: 6,
  }),
];

module.exports = {
  DEMO_CLOCK,
  restaurant,
  products,
  driver,
  orders,
  orderEvents,
};
