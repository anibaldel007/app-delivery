'use strict';

const mongoose = require('mongoose');

const {
  EMAIL_PATTERN,
  ROLES,
  USER_ROLES,
} = require('../domain/constants');

const { Schema } = mongoose;

/**
 * Identidad de la aplicación. `Driver` sigue siendo el perfil operativo del
 * repartidor: `User.driverId` apunta a él y nunca duplica nombre ni email.
 *
 * `passwordHash` usa `select: false`: una consulta normal no lo devuelve.
 * La Fase 7 (login) deberá pedirlo explícitamente con `.select('+passwordHash')`.
 */
const userSchema = new Schema(
  {
    _id: { type: String, required: true },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: EMAIL_PATTERN,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true },
    active: { type: Boolean, default: true },
    driverId: { type: String, ref: 'Driver', default: null },
  },
  { versionKey: false, timestamps: true, collection: 'users' },
);

// Un admin no tiene driver y un driver no puede existir sin perfil operativo.
userSchema.pre('validate', function validateRoleDriver() {
  if (this.role === ROLES.ADMIN && this.driverId) {
    this.invalidate('driverId', 'admin-no-driver', this.driverId);
  }
  if (this.role === ROLES.DRIVER && !this.driverId) {
    this.invalidate('driverId', 'driver-requiere-driver');
  }
});

userSchema.index({ email: 1 }, { unique: true });
// Índice único parcial: varios admins conviven con `driverId: null`, pero un
// driver solo puede tener una cuenta.
userSchema.index(
  { driverId: 1 },
  { unique: true, partialFilterExpression: { driverId: { $type: 'string' } } },
);

module.exports = mongoose.model('User', userSchema);
