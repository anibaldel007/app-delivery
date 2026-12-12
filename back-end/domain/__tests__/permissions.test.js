'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  ACTION,
  PERMISSIONS,
  RESOURCE,
  can,
  rolesFor,
} = require('../permissions');
const { ROLES, USER_ROLES } = require('../constants');

// Tabla canónica del spec: recurso:acción -> roles permitidos.
// Cualquier celda no listada aquí debe devolver `false` para ambos roles.
const MATRIX = {
  'orders:read': [ROLES.ADMIN, ROLES.DRIVER],
  'orders:create': [ROLES.ADMIN],
  'orders:transition': [ROLES.ADMIN],
  'orders:dispatch': [ROLES.ADMIN],
  'orders:deliver': [ROLES.DRIVER],
  'orders:pay': [ROLES.ADMIN],
  'products:read': [ROLES.ADMIN],
  'products:create': [ROLES.ADMIN],
  'products:update': [ROLES.ADMIN],
  'products:delete': [ROLES.ADMIN],
  'drivers:read': [ROLES.ADMIN],
  'drivers:create': [ROLES.ADMIN],
  'drivers:update': [ROLES.ADMIN],
  'users:read': [ROLES.ADMIN],
  'users:create': [ROLES.ADMIN],
  'users:update': [ROLES.ADMIN],
  'events:read': [ROLES.ADMIN],
  'restaurant:read': [ROLES.ADMIN, ROLES.DRIVER],
  'restaurant:update': [ROLES.ADMIN],
};

const RESOURCES = Object.values(RESOURCE);
const ACTIONS = Object.values(ACTION);

test('can coincide con la tabla canónica en las 6 × 8 celdas × 2 roles', () => {
  for (const resource of RESOURCES) {
    for (const action of ACTIONS) {
      const expected = MATRIX[`${resource}:${action}`] ?? [];
      for (const role of USER_ROLES) {
        assert.equal(
          can(role, resource, action),
          expected.includes(role),
          `${role} → ${resource}:${action}`,
        );
      }
    }
  }
});

test('solo declara celdas de la tabla y con los roles esperados', () => {
  const declared = [];
  for (const [resource, actions] of Object.entries(PERMISSIONS)) {
    for (const [action, roles] of Object.entries(actions)) {
      declared.push(`${resource}:${action}`);
      assert.deepEqual(
        [...roles].sort(),
        [...(MATRIX[`${resource}:${action}`] ?? [])].sort(),
      );
    }
  }
  assert.deepEqual(declared.sort(), Object.keys(MATRIX).sort());
});

test('rolesFor devuelve los roles de la celda y una lista vacía si no existe', () => {
  assert.deepEqual([...rolesFor(RESOURCE.ORDERS, ACTION.READ)], [ROLES.ADMIN, ROLES.DRIVER]);
  assert.deepEqual([...rolesFor(RESOURCE.ORDERS, ACTION.DELIVER)], [ROLES.DRIVER]);
  assert.deepEqual([...rolesFor(RESOURCE.ORDERS, ACTION.DELETE)], []);
  assert.deepEqual([...rolesFor('otro', ACTION.READ)], []);
  assert.deepEqual([...rolesFor(RESOURCE.ORDERS, 'otro')], []);
});

test('la matriz es inmutable de forma profunda', () => {
  assert.ok(Object.isFrozen(PERMISSIONS));
  for (const actions of Object.values(PERMISSIONS)) {
    assert.ok(Object.isFrozen(actions));
    for (const roles of Object.values(actions)) {
      assert.ok(Object.isFrozen(roles));
    }
  }
});

test('USER_ROLES, RESOURCE y ACTION están congelados y solo contienen lo declarado', () => {
  assert.ok(Object.isFrozen(USER_ROLES));
  assert.ok(Object.isFrozen(RESOURCE));
  assert.ok(Object.isFrozen(ACTION));
  assert.deepEqual([...USER_ROLES], ['admin', 'driver']);
  assert.deepEqual(RESOURCES, ['orders', 'products', 'drivers', 'users', 'events', 'restaurant']);
  assert.deepEqual(ACTIONS, [
    'read',
    'create',
    'update',
    'delete',
    'transition',
    'dispatch',
    'deliver',
    'pay',
  ]);
});

test('solo aparecen roles declarados en la matriz', () => {
  for (const actions of Object.values(PERMISSIONS)) {
    for (const roles of Object.values(actions)) {
      for (const role of roles) assert.ok(USER_ROLES.includes(role));
    }
  }
});

test('entradas desconocidas devuelven false sin lanzar', () => {
  assert.equal(can('otro', RESOURCE.ORDERS, ACTION.READ), false);
  assert.equal(can(ROLES.ADMIN, 'otro', ACTION.READ), false);
  assert.equal(can(ROLES.ADMIN, RESOURCE.ORDERS, 'otro'), false);
  assert.equal(can(undefined, undefined, undefined), false);
  assert.equal(can(ROLES.ADMIN, RESOURCE.ORDERS, ACTION.DELETE), false);
  assert.doesNotThrow(() => can(null, null, null));
});
