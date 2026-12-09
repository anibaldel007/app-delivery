'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  ERROR_CODES,
} = require('../errors');
const {
  assertIsoTimestamp,
  formatDateTime,
  formatMoney,
  makeTraceId,
  nowIso,
} = require('../format');
const { throwsCode } = require('./helpers');

const FIXED = '2026-12-08T18:00:00.000Z';

test('formatMoney devuelve bolivianos con dos decimales', () => {
  assert.match(formatMoney(8500), /^Bs\s85,00$/);
  assert.match(formatMoney(0), /^Bs\s0,00$/);
  assert.match(formatMoney(123456), /^Bs\s1\.234,56$/);
});

test('formatMoney rechaza importes no enteros o negativos', () => {
  for (const value of [-1, 12.5, Number.NaN, Number.POSITIVE_INFINITY, '8500', null]) {
    throwsCode(() => formatMoney(value), ERROR_CODES.INVALID_AMOUNT);
  }
});

test('formatDateTime usa es-BO y America/La_Paz de forma determinista', () => {
  const formatted = formatDateTime(FIXED);
  assert.match(formatted, /^8\/12\/26,\s2:00\sp\.\sm\.$/);
  assert.equal(formatDateTime(FIXED), formatted);
});

test('formatDateTime rechaza fechas inválidas', () => {
  for (const value of ['no-es-fecha', '', null, 123]) {
    throwsCode(() => formatDateTime(value), ERROR_CODES.INVALID_EVENT_CONTEXT);
  }
});

test('assertIsoTimestamp acepta ISO y rechaza valores inválidos', () => {
  assert.equal(assertIsoTimestamp(FIXED), FIXED);
  throwsCode(() => assertIsoTimestamp('2026-13-45'), ERROR_CODES.INVALID_EVENT_CONTEXT);
});

test('makeTraceId genera trazas únicas con el prefijo esperado', () => {
  const first = makeTraceId();
  const second = makeTraceId();
  assert.match(first, /^trace_[0-9a-f-]{36}$/);
  assert.match(second, /^trace_[0-9a-f-]{36}$/);
  assert.notEqual(first, second);
});

test('nowIso devuelve una fecha ISO válida', () => {
  const value = nowIso();
  assert.equal(typeof value, 'string');
  assert.ok(!Number.isNaN(new Date(value).getTime()));
  assert.equal(value, new Date(value).toISOString());
});
