'use strict';

const { randomUUID } = require('node:crypto');
const { DomainError, ERROR_CODES } = require('./errors');

const currencyFormatter = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateTimeFormatter = new Intl.DateTimeFormat('es-BO', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/La_Paz',
});

function nowIso() {
  return new Date().toISOString();
}

function assertIsoTimestamp(value, field = 'timestamp') {
  if (typeof value !== 'string' || Number.isNaN(new Date(value).getTime())) {
    throw new DomainError(
      ERROR_CODES.INVALID_EVENT_CONTEXT,
      `${field} debe ser una fecha ISO 8601 válida.`,
    );
  }
  return value;
}

function assertCents(value, field = 'importe') {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new DomainError(
      ERROR_CODES.INVALID_AMOUNT,
      `${field} debe ser un entero de centavos no negativo.`,
    );
  }
  return value;
}

function formatMoney(cents) {
  assertCents(cents);
  return currencyFormatter.format(cents / 100);
}

function formatDateTime(iso) {
  assertIsoTimestamp(iso);
  return dateTimeFormatter.format(new Date(iso));
}

function makeTraceId() {
  return `trace_${randomUUID()}`;
}

module.exports = {
  nowIso,
  assertIsoTimestamp,
  assertCents,
  formatMoney,
  formatDateTime,
  makeTraceId,
};
