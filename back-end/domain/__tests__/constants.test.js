'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  CATEGORIES,
  EVENT_TYPES,
  MODULES,
  POS_LABELS,
  POS_STATUSES,
  STATUS,
  STATUSES,
  STATUS_LABELS,
  TRANSITIONS,
} = require('../constants');
const { DomainError, ERROR_CODES } = require('../errors');

const EXPECTED_TRANSITIONS = [
  'created->confirmed',
  'created->cancelled',
  'confirmed->preparing',
  'confirmed->cancelled',
  'preparing->ready',
  'ready->out_for_delivery',
  'out_for_delivery->delivered',
].sort();

test('declara los 7 estados operativos y sus etiquetas', () => {
  assert.equal(STATUSES.length, 7);
  assert.deepEqual(STATUSES, [
    'created',
    'confirmed',
    'preparing',
    'ready',
    'out_for_delivery',
    'delivered',
    'cancelled',
  ]);
  for (const status of STATUSES) {
    assert.equal(typeof STATUS_LABELS[status], 'string');
    assert.ok(STATUS_LABELS[status].length > 0);
  }
});

test('declara los 3 estados POS y sus etiquetas', () => {
  assert.deepEqual(POS_STATUSES, ['draft', 'paid', 'cancel']);
  for (const status of POS_STATUSES) {
    assert.equal(typeof POS_LABELS[status], 'string');
  }
});

test('declara los 4 tipos de evento y los 4 módulos', () => {
  assert.deepEqual(EVENT_TYPES, ['created', 'status_changed', 'payment_closed', 'seed']);
  assert.deepEqual(MODULES, ['customer', 'pos', 'driver', 'system']);
});

test('declara las 5 categorías sin el filtro "Todos"', () => {
  assert.equal(CATEGORIES.length, 5);
  assert.ok(!CATEGORIES.includes('Todos'));
});

test('solo expone las 7 transiciones esperadas', () => {
  const allowed = [];
  for (const [from, targets] of Object.entries(TRANSITIONS)) {
    for (const to of targets) allowed.push(`${from}->${to}`);
  }
  assert.deepEqual(allowed.sort(), EXPECTED_TRANSITIONS);
});

test('rechaza los 42 pares restantes de los 49 posibles', () => {
  let invalid = 0;
  for (const from of STATUSES) {
    for (const to of STATUSES) {
      if (TRANSITIONS[from].includes(to)) continue;
      invalid += 1;
    }
  }
  assert.equal(invalid, 42);
});

test('los estados terminales no tienen salida', () => {
  assert.deepEqual(TRANSITIONS[STATUS.DELIVERED], []);
  assert.deepEqual(TRANSITIONS[STATUS.CANCELLED], []);
});

test('congela las constantes y sus listas internas', () => {
  assert.ok(Object.isFrozen(TRANSITIONS));
  assert.ok(Object.isFrozen(TRANSITIONS[STATUS.CREATED]));
  assert.ok(Object.isFrozen(STATUSES));
  assert.ok(Object.isFrozen(CATEGORIES));
  assert.ok(Object.isFrozen(STATUS_LABELS));
});

test('DomainError expone code y statusCode', () => {
  const error = new DomainError(ERROR_CODES.INVALID_TRANSITION);
  assert.ok(error instanceof Error);
  assert.ok(error instanceof DomainError);
  assert.equal(error.name, 'DomainError');
  assert.equal(error.code, 'INVALID_TRANSITION');
  assert.equal(error.statusCode, 409);

  const validation = new DomainError(ERROR_CODES.EMPTY_ORDER, 'Pedido vacío.');
  assert.equal(validation.statusCode, 400);
  assert.equal(validation.message, 'Pedido vacío.');
});

test('DomainError rechaza códigos desconocidos', () => {
  assert.throws(() => new DomainError('NO_EXISTE'), /desconocido/);
});
