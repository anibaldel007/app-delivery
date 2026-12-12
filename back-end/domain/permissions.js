'use strict';

const { ROLES, USER_ROLES } = require('./constants');

const RESOURCE = Object.freeze({
  ORDERS: 'orders',
  PRODUCTS: 'products',
  DRIVERS: 'drivers',
  USERS: 'users',
  EVENTS: 'events',
  RESTAURANT: 'restaurant',
});

const ACTION = Object.freeze({
  READ: 'read',
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  TRANSITION: 'transition',
  DISPATCH: 'dispatch',
  DELIVER: 'deliver',
  PAY: 'pay',
});

function allow(...roles) {
  return Object.freeze(roles);
}

/**
 * Matriz declarativa rol × recurso × acción.
 * No implementa scoping por fila: `driver` puede `orders:read`, pero solo
 * deberá leer los pedidos con `driverId === session.driverId` (Fase 7).
 */
const PERMISSIONS = Object.freeze({
  [RESOURCE.ORDERS]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN, ROLES.DRIVER),
    [ACTION.CREATE]: allow(ROLES.ADMIN),
    [ACTION.TRANSITION]: allow(ROLES.ADMIN),
    [ACTION.DISPATCH]: allow(ROLES.ADMIN),
    [ACTION.DELIVER]: allow(ROLES.DRIVER),
    [ACTION.PAY]: allow(ROLES.ADMIN),
  }),
  [RESOURCE.PRODUCTS]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN),
    [ACTION.CREATE]: allow(ROLES.ADMIN),
    [ACTION.UPDATE]: allow(ROLES.ADMIN),
    [ACTION.DELETE]: allow(ROLES.ADMIN),
  }),
  [RESOURCE.DRIVERS]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN),
    [ACTION.CREATE]: allow(ROLES.ADMIN),
    [ACTION.UPDATE]: allow(ROLES.ADMIN),
  }),
  [RESOURCE.USERS]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN),
    [ACTION.CREATE]: allow(ROLES.ADMIN),
    [ACTION.UPDATE]: allow(ROLES.ADMIN),
  }),
  [RESOURCE.EVENTS]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN),
  }),
  [RESOURCE.RESTAURANT]: Object.freeze({
    [ACTION.READ]: allow(ROLES.ADMIN, ROLES.DRIVER),
    [ACTION.UPDATE]: allow(ROLES.ADMIN),
  }),
});

function rolesFor(resource, action) {
  return PERMISSIONS[resource]?.[action] ?? Object.freeze([]);
}

function can(role, resource, action) {
  const roles = PERMISSIONS[resource]?.[action];
  return USER_ROLES.includes(role) && Array.isArray(roles) && roles.includes(role);
}

module.exports = {
  RESOURCE,
  ACTION,
  PERMISSIONS,
  rolesFor,
  can,
};
