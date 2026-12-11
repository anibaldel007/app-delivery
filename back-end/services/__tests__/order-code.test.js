'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { nextOrderCode } = require('../order-code');

test('nextOrderCode usa DOS-1001 cuando no hay pedidos', () => {
  assert.equal(nextOrderCode([]), 'DOS-1001');
  assert.equal(nextOrderCode(), 'DOS-1001');
});

test('nextOrderCode continúa la secuencia del seed', () => {
  assert.equal(
    nextOrderCode(['DOS-1041', 'DOS-1042', 'DOS-1043', 'DOS-1044']),
    'DOS-1045',
  );
});

test('nextOrderCode toma el mayor sufijo aunque haya huecos', () => {
  assert.equal(nextOrderCode(['DOS-1041', 'DOS-1044', 'DOS-1042']), 'DOS-1045');
  assert.equal(nextOrderCode(['DOS-1001', 'DOS-1009', 'DOS-1003']), 'DOS-1010');
});

test('nextOrderCode ignora códigos con formato inválido', () => {
  assert.equal(
    nextOrderCode(['DOS-1044', 'PED-2000', '', null, 42, 'DOS-abc']),
    'DOS-1045',
  );
});

test('nextOrderCode acepta objetos con code', () => {
  assert.equal(nextOrderCode([{ code: 'DOS-1044' }, { code: 'DOS-1041' }]), 'DOS-1045');
});

test('nextOrderCode desborda los cuatro dígitos sin truncar', () => {
  assert.equal(nextOrderCode(['DOS-9999']), 'DOS-10000');
});

test('nextOrderCode rellena con ceros hasta cuatro dígitos', () => {
  assert.equal(nextOrderCode(['DOS-0001']), 'DOS-0002');
});
