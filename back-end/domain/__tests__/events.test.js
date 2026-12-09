'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ERROR_CODES } = require('../errors');
const { buildEvent } = require('../events');
const { EVENT_ID, NOW, TRACE } = require('./fixtures');
const { throwsCode } = require('./helpers');

function build(overrides = {}) {
  return buildEvent({
    orderId: 'DOS-1041',
    type: 'status_changed',
    from: 'created',
    to: 'confirmed',
    actor: 'POS',
    module: 'pos',
    timestamp: NOW,
    traceId: TRACE,
    id: EVENT_ID,
    ...overrides,
  });
}

test('construye un evento completo y determinista', () => {
  assert.deepEqual(build(), {
    id: EVENT_ID,
    orderId: 'DOS-1041',
    type: 'status_changed',
    label: 'Confirmado',
    from: 'created',
    to: 'confirmed',
    actor: 'POS',
    module: 'pos',
    timestamp: NOW,
    traceId: TRACE,
    driverId: null,
  });
});

test('genera etiquetas por tipo de evento', () => {
  assert.equal(
    build({ type: 'created', from: null, to: 'created' }).label,
    'Pedido creado',
  );
  assert.equal(build({ to: 'ready' }).label, 'Listo');
  assert.equal(build({ type: 'payment_closed', from: null, to: null }).label, 'Cerrado y pagado');
  assert.equal(build({ type: 'seed', from: null, to: 'delivered' }).label, 'Entregado');
});

test('permite etiqueta explícita', () => {
  assert.equal(build({ label: 'Etiqueta propia' }).label, 'Etiqueta propia');
});

test('permite from y to nulos', () => {
  const event = build({ type: 'payment_closed', from: null, to: null });
  assert.equal(event.from, null);
  assert.equal(event.to, null);
});

test('conserva el driverId cuando la operación lo informa', () => {
  assert.equal(build({ driverId: 'driver_01' }).driverId, 'driver_01');
});

test('genera id y traceId cuando no se inyectan', () => {
  const event = buildEvent({
    orderId: 'DOS-1041',
    type: 'created',
    actor: 'Sofía Torres',
    module: 'customer',
    to: 'created',
  });
  assert.match(event.id, /^[0-9a-f-]{36}$/);
  assert.match(event.traceId, /^trace_[0-9a-f-]{36}$/);
  assert.ok(!Number.isNaN(new Date(event.timestamp).getTime()));
});

test('normaliza actor y orderId', () => {
  const event = build({ actor: '  POS  ', orderId: '  DOS-1041  ' });
  assert.equal(event.actor, 'POS');
  assert.equal(event.orderId, 'DOS-1041');
});

test('rechaza un orderId vacío', () => {
  for (const orderId of ['', '   ', null, 123]) {
    throwsCode(() => build({ orderId }), ERROR_CODES.INVALID_EVENT_CONTEXT);
  }
});

test('rechaza un tipo de evento desconocido', () => {
  throwsCode(() => build({ type: 'dispatched' }), ERROR_CODES.INVALID_EVENT_CONTEXT);
});

test('rechaza un actor vacío', () => {
  for (const actor of ['', '   ', null, 42]) {
    throwsCode(() => build({ actor }), ERROR_CODES.INVALID_EVENT_CONTEXT);
  }
});

test('rechaza un módulo desconocido', () => {
  throwsCode(() => build({ module: 'erp' }), ERROR_CODES.INVALID_EVENT_CONTEXT);
});

test('rechaza estados operativos desconocidos', () => {
  throwsCode(() => build({ from: 'closed' }), ERROR_CODES.INVALID_EVENT_CONTEXT);
  throwsCode(() => build({ to: 'closed' }), ERROR_CODES.INVALID_EVENT_CONTEXT);
});

test('rechaza un timestamp inválido', () => {
  throwsCode(() => build({ timestamp: 'ayer' }), ERROR_CODES.INVALID_EVENT_CONTEXT);
});
