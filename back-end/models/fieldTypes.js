'use strict';

/**
 * Campo numérico entero reutilizable. `min` es opcional.
 * Se devuelve un objeto nuevo por cada uso para no compartir opciones entre paths.
 */
function integerField({ min } = {}) {
  return {
    type: Number,
    ...(min === undefined ? {} : { min }),
    validate: {
      validator: Number.isInteger,
      message: '{PATH} debe ser un número entero.',
    },
  };
}

/** Importe entero en centavos, nunca negativo ni decimal. */
function centsField() {
  return integerField({ min: 0 });
}

module.exports = { integerField, centsField };
