'use strict';

const assert = require('node:assert/strict');
const { DomainError } = require('../errors');

function throwsCode(fn, code) {
  assert.throws(fn, (error) => {
    assert.ok(
      error instanceof DomainError,
      `Se esperaba DomainError, se recibió ${error && error.name}`,
    );
    assert.equal(error.code, code);
    assert.ok([400, 409].includes(error.statusCode));
    return true;
  });
}

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

module.exports = { throwsCode, deepFreeze, clone };
