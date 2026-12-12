'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  PASSWORD_HASH_PREFIX,
  hashPassword,
  verifyPassword,
} = require('../passwords');

test('hashPassword y verifyPassword hacen ida y vuelta', () => {
  const hash = hashPassword('secreto-123');
  assert.equal(verifyPassword('secreto-123', hash), true);
});

test('el hash usa el formato versionado scrypt con parámetros', () => {
  const hash = hashPassword('secreto-123');
  const parts = hash.split('$');
  assert.equal(parts.length, 6);
  assert.equal(parts[0], PASSWORD_HASH_PREFIX);
  assert.equal(parts[0], 'scrypt');
  assert.deepEqual(parts.slice(1, 4), ['16384', '8', '1']);
  assert.ok(parts[4].length > 0);
  assert.ok(parts[5].length > 0);
});

test('dos hashes de la misma contraseña difieren por la sal aleatoria', () => {
  const first = hashPassword('secreto-123');
  const second = hashPassword('secreto-123');
  assert.notEqual(first, second);
  assert.equal(verifyPassword('secreto-123', first), true);
  assert.equal(verifyPassword('secreto-123', second), true);
});

test('acepta una sal explícita y es determinista', () => {
  const salt = 'sal-de-prueba';
  const first = hashPassword('secreto-123', { salt });
  const second = hashPassword('secreto-123', { salt });
  assert.equal(first, second);
  assert.equal(verifyPassword('secreto-123', first), true);
});

test('una contraseña incorrecta devuelve false', () => {
  const hash = hashPassword('secreto-123');
  assert.equal(verifyPassword('secreto-124', hash), false);
  assert.equal(verifyPassword('', hash), false);
});

test('el hash no contiene la contraseña en claro', () => {
  const hash = hashPassword('secreto-123');
  assert.ok(!hash.includes('secreto-123'));
});

test('un hash malformado devuelve false sin lanzar', () => {
  const cases = [
    '',
    'texto-plano',
    'scrypt$16384$8$1$solo-cuatro-partes',
    'bcrypt$16384$8$1$c2FsdA==$a2V5',
    'scrypt$0$8$1$c2FsdA==$a2V5',
    'scrypt$N$a$1$c2FsdA==$a2V5',
    'scrypt$16384$8$1$$a2V5',
    'scrypt$16384$8$1$c2FsdA==$',
  ];
  for (const stored of cases) {
    assert.doesNotThrow(() => verifyPassword('secreto-123', stored));
    assert.equal(verifyPassword('secreto-123', stored), false, stored);
  }
});

test('verifyPassword devuelve false con entradas que no son strings', () => {
  assert.equal(verifyPassword(null, hashPassword('secreto-123')), false);
  assert.equal(verifyPassword('secreto-123', null), false);
  assert.equal(verifyPassword(undefined, undefined), false);
});

test('hashPassword rechaza contraseñas que no son strings', () => {
  assert.throws(() => hashPassword(null), TypeError);
  assert.throws(() => hashPassword(123), TypeError);
});
