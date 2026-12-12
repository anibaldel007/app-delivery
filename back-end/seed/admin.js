'use strict';

const {
  EMAIL_PATTERN,
  PASSWORD_MIN_LENGTH,
  ROLES,
} = require('../domain/constants');
const { hashPassword: defaultHashPassword } = require('../services/passwords');
const { DEMO_CLOCK } = require('./data');

const ADMIN_ID = 'user_admin';

const SKIP_MESSAGE = 'Admin no creado: define ADMIN_EMAIL y ADMIN_PASSWORD';

/**
 * Decide qué hacer con las variables `ADMIN_*` antes de tocar Mongo.
 *
 * - Ambas vacías → `{ action: 'skip', message }` (el seed demo sigue igual).
 * - Una sola definida, email inválido o contraseña corta → lanza un Error que
 *   nombra el problema. El seed debe llamar a esta función antes de escribir.
 *
 * Devuelve la contraseña sin recortar: no se altera en silencio.
 *
 * @param {Record<string, string|undefined>} env
 * @returns {{ action: 'skip', message: string } | { action: 'create', email: string, password: string }}
 */
function resolveAdminInput(env = {}) {
  const email = typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim() : '';
  const password = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';

  if (!email && !password) {
    return { action: 'skip', message: SKIP_MESSAGE };
  }
  if (!email) {
    throw new Error('Falta ADMIN_EMAIL: define ADMIN_EMAIL y ADMIN_PASSWORD para crear el admin.');
  }

  const normalizedEmail = email.toLowerCase();
  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    throw new Error(`ADMIN_EMAIL inválido: ${email}`);
  }
  if (!password) {
    throw new Error('Falta ADMIN_PASSWORD: define ADMIN_EMAIL y ADMIN_PASSWORD para crear el admin.');
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    throw new Error(`ADMIN_PASSWORD debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`);
  }

  return { action: 'create', email: normalizedEmail, password };
}

/**
 * Construye el upsert idempotente del admin con `_id` fijo y `$setOnInsert`.
 * Re-ejecutar el seed no reescribe email, rol, contraseña ni `updatedAt`.
 *
 * `timestamps: false` evita que Mongoose agregue `$set.updatedAt` en cada
 * ejecución; las dos fechas se insertan una sola vez con el reloj demo.
 *
 * @param {{ email: string, password: string, hashPassword?: Function, now?: string|Date }} input
 * @returns {{ filter: object, update: object, options: object }}
 */
function buildAdminUpsert({
  email,
  password,
  hashPassword = defaultHashPassword,
  now = DEMO_CLOCK,
}) {
  const timestamp = new Date(now);

  return {
    filter: { _id: ADMIN_ID },
    update: {
      $setOnInsert: {
        _id: ADMIN_ID,
        email: email.trim().toLowerCase(),
        passwordHash: hashPassword(password),
        role: ROLES.ADMIN,
        active: true,
        driverId: null,
        createdAt: timestamp,
        updatedAt: timestamp,
      },
    },
    options: { upsert: true, timestamps: false },
  };
}

module.exports = {
  ADMIN_ID,
  SKIP_MESSAGE,
  resolveAdminInput,
  buildAdminUpsert,
};
