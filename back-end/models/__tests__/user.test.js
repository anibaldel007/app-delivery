'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { User } = require('..');

function validAdmin() {
  return {
    _id: 'user_admin',
    email: 'admin@deliveryos.test',
    passwordHash: 'scrypt$16384$8$1$c2FsdA==$a2V5',
    role: 'admin',
    active: true,
    driverId: null,
  };
}

function validDriverUser() {
  return {
    _id: 'user_driver_01',
    email: 'luis@deliveryos.test',
    passwordHash: 'scrypt$16384$8$1$c2FsdA==$a2V5',
    role: 'driver',
    active: true,
    driverId: 'driver_01',
  };
}

async function errorsFor(Model, data) {
  try {
    await new Model(data).validate();
    return {};
  } catch (error) {
    assert.equal(error.name, 'ValidationError');
    return error.errors;
  }
}

function findIndex(schema, fields) {
  return schema
    .indexes()
    .find(([indexFields]) => JSON.stringify(indexFields) === JSON.stringify(fields));
}

test('User valida un admin y un driver', async () => {
  assert.deepEqual(await errorsFor(User, validAdmin()), {});
  assert.deepEqual(await errorsFor(User, validDriverUser()), {});
});

test('User aplica active por defecto a true', () => {
  const data = validAdmin();
  delete data.active;
  const user = new User(data);
  assert.equal(user.active, true);
});

test('User normaliza el email a minúsculas y sin espacios', () => {
  const user = new User({ ...validAdmin(), email: '  Admin@DeliveryOS.TEST  ' });
  assert.equal(user.email, 'admin@deliveryos.test');
});

test('User rechaza un email inválido', async () => {
  const errors = await errorsFor(User, { ...validAdmin(), email: 'sin-arroba' });
  assert.ok(errors.email);
});

test('User exige passwordHash', async () => {
  const errors = await errorsFor(User, { ...validAdmin(), passwordHash: undefined });
  assert.ok(errors.passwordHash);
});

test('passwordHash no se selecciona por defecto', () => {
  const path = User.schema.path('passwordHash');
  assert.equal(path.options.select, false);
});

test('User rechaza roles fuera de admin|driver', async () => {
  const errors = await errorsFor(User, { ...validAdmin(), role: 'manager' });
  assert.ok(errors.role);
});

test('User rechaza un admin con driverId', async () => {
  const errors = await errorsFor(User, { ...validAdmin(), driverId: 'driver_01' });
  assert.ok(errors.driverId);
  assert.equal(errors.driverId.message, 'admin-no-driver');
});

test('User rechaza un driver sin driverId', async () => {
  const errors = await errorsFor(User, { ...validDriverUser(), driverId: null });
  assert.ok(errors.driverId);
  assert.equal(errors.driverId.message, 'driver-requiere-driver');
});

test('User declara email único y driverId único parcial', () => {
  const emailIndex = findIndex(User.schema, { email: 1 });
  assert.ok(emailIndex);
  assert.equal(emailIndex[1]?.unique, true);

  const driverIndex = findIndex(User.schema, { driverId: 1 });
  assert.ok(driverIndex);
  assert.equal(driverIndex[1]?.unique, true);
  assert.deepEqual(driverIndex[1]?.partialFilterExpression, {
    driverId: { $type: 'string' },
  });
});

test('User usa versionKey: false y timestamps', () => {
  assert.equal(User.schema.options.versionKey, false);
  assert.equal(User.schema.options.timestamps, true);
});
