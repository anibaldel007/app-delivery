'use strict';

const crypto = require('node:crypto');

const PASSWORD_HASH_PREFIX = 'scrypt';
const SCRYPT_PARAMS = Object.freeze({ N: 16384, r: 8, p: 1 });
const SCRYPT_MAX_MEM = 64 * 1024 * 1024;
const SALT_BYTES = 16;
const KEY_BYTES = 64;

/**
 * Genera un hash versionado con sal aleatoria:
 * `scrypt$16384$8$1$<saltBase64>$<keyBase64>`
 *
 * Los parámetros quedan dentro del hash para que una futura rotación de
 * coste no invalide los hashes existentes.
 *
 * @param {string} plain
 * @param {{ salt?: string|Buffer }} [options]
 * @returns {string}
 */
function hashPassword(plain, { salt } = {}) {
  if (typeof plain !== 'string') {
    throw new TypeError('La contraseña debe ser un string.');
  }

  const saltBuffer = salt === undefined ? crypto.randomBytes(SALT_BYTES) : Buffer.from(salt);
  const key = crypto.scryptSync(plain, saltBuffer, KEY_BYTES, SCRYPT_PARAMS);

  return [
    PASSWORD_HASH_PREFIX,
    SCRYPT_PARAMS.N,
    SCRYPT_PARAMS.r,
    SCRYPT_PARAMS.p,
    saltBuffer.toString('base64'),
    key.toString('base64'),
  ].join('$');
}

/**
 * Verifica una contraseña contra un hash guardado. Nunca lanza: un formato
 * inválido o una sal/longitud incoherente devuelven `false`.
 *
 * @param {string} plain
 * @param {string} stored
 * @returns {boolean}
 */
function verifyPassword(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string') return false;

  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== PASSWORD_HASH_PREFIX) return false;

  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every((value) => Number.isInteger(value) && value > 0)) return false;

  const salt = Buffer.from(parts[4], 'base64');
  const expected = Buffer.from(parts[5], 'base64');
  if (salt.length === 0 || expected.length === 0) return false;

  let actual;
  try {
    actual = crypto.scryptSync(plain, salt, expected.length, { N, r, p, maxmem: SCRYPT_MAX_MEM });
  } catch {
    return false;
  }

  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = {
  PASSWORD_HASH_PREFIX,
  hashPassword,
  verifyPassword,
};
