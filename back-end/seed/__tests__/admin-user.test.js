'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  ADMIN_ID,
  SKIP_MESSAGE,
  buildAdminUpsert,
  resolveAdminInput,
} = require('../admin');
const { verifyPassword } = require('../../services/passwords');
const { DEMO_CLOCK } = require('../data');

test('sin ADMIN_EMAIL ni ADMIN_PASSWORD el admin se omite con un log claro', () => {
  for (const env of [{}, { ADMIN_EMAIL: '', ADMIN_PASSWORD: '' }, { ADMIN_EMAIL: '  ' }]) {
    const input = resolveAdminInput(env);
    assert.equal(input.action, 'skip');
    assert.equal(input.message, 'Admin no creado: define ADMIN_EMAIL y ADMIN_PASSWORD');
    assert.equal(input.message, SKIP_MESSAGE);
  }
});

test('con ADMIN_EMAIL definido y ADMIN_PASSWORD vacío falla nombrando la variable', () => {
  assert.throws(
    () => resolveAdminInput({ ADMIN_EMAIL: 'admin@deliveryos.test', ADMIN_PASSWORD: '' }),
    /ADMIN_PASSWORD/,
  );
});

test('con ADMIN_PASSWORD definido y ADMIN_EMAIL vacío falla nombrando la variable', () => {
  assert.throws(
    () => resolveAdminInput({ ADMIN_EMAIL: '', ADMIN_PASSWORD: 'secreto-123' }),
    /ADMIN_EMAIL/,
  );
});

test('un ADMIN_EMAIL inválido falla con cualquier contraseña', () => {
  for (const password of ['', 'secreto-123']) {
    assert.throws(
      () => resolveAdminInput({ ADMIN_EMAIL: 'sin-arroba', ADMIN_PASSWORD: password }),
      /ADMIN_EMAIL inválido/,
    );
  }
});

test('una contraseña de menos de 8 caracteres falla', () => {
  assert.throws(
    () => resolveAdminInput({ ADMIN_EMAIL: 'admin@deliveryos.test', ADMIN_PASSWORD: 'corta' }),
    /al menos 8 caracteres/,
  );
});

test('con variables válidas devuelve un create con el email normalizado', () => {
  const input = resolveAdminInput({
    ADMIN_EMAIL: '  Admin@DeliveryOS.TEST  ',
    ADMIN_PASSWORD: '  secreto-123  ',
  });

  assert.equal(input.action, 'create');
  assert.equal(input.email, 'admin@deliveryos.test');
  // La contraseña no se recorta.
  assert.equal(input.password, '  secreto-123  ');
});

test('buildAdminUpsert usa _id fijo, $setOnInsert y ningún $set', () => {
  const { filter, update, options } = buildAdminUpsert({
    email: 'Admin@DeliveryOS.TEST',
    password: 'secreto-123',
    hashPassword: () => 'hash-de-prueba',
  });

  assert.deepEqual(filter, { _id: ADMIN_ID });
  assert.deepEqual(Object.keys(update), ['$setOnInsert']);
  assert.equal(update.$set, undefined);
  assert.equal(update.$setOnInsert._id, ADMIN_ID);
  assert.equal(update.$setOnInsert.email, 'admin@deliveryos.test');
  assert.equal(update.$setOnInsert.passwordHash, 'hash-de-prueba');
  assert.equal(update.$setOnInsert.role, 'admin');
  assert.equal(update.$setOnInsert.active, true);
  assert.equal(update.$setOnInsert.driverId, null);
  assert.equal(options.upsert, true);
  assert.equal(options.timestamps, false);
});

test('buildAdminUpsert genera un hash verificable y nunca guarda texto plano', () => {
  const password = 'secreto-123';
  const { update } = buildAdminUpsert({ email: 'admin@deliveryos.test', password });
  const stored = update.$setOnInsert.passwordHash;

  assert.match(stored, /^scrypt\$/);
  assert.equal(verifyPassword(password, stored), true);
  assert.equal(verifyPassword('otra-contraseña', stored), false);
  assert.ok(!JSON.stringify(update).includes(password));
});

test('buildAdminUpsert usa el reloj demo y es determinista con hash inyectado', () => {
  const first = buildAdminUpsert({
    email: 'admin@deliveryos.test',
    password: 'secreto-123',
    hashPassword: () => 'hash-fijo',
  });
  const second = buildAdminUpsert({
    email: 'admin@deliveryos.test',
    password: 'secreto-123',
    hashPassword: () => 'hash-fijo',
  });

  const expected = new Date(DEMO_CLOCK);
  assert.deepEqual(first, second);
  assert.equal(first.update.$setOnInsert.createdAt.toISOString(), expected.toISOString());
  assert.equal(first.update.$setOnInsert.updatedAt.toISOString(), expected.toISOString());
});
