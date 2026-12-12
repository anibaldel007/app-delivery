'use strict';

const STATUS = Object.freeze({
  CREATED: 'created',
  CONFIRMED: 'confirmed',
  PREPARING: 'preparing',
  READY: 'ready',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
});

const STATUSES = Object.freeze(Object.values(STATUS));

const POS_STATUS = Object.freeze({
  DRAFT: 'draft',
  PAID: 'paid',
  CANCEL: 'cancel',
});

const POS_STATUSES = Object.freeze(Object.values(POS_STATUS));

const EVENT_TYPE = Object.freeze({
  CREATED: 'created',
  STATUS_CHANGED: 'status_changed',
  PAYMENT_CLOSED: 'payment_closed',
  SEED: 'seed',
});

const EVENT_TYPES = Object.freeze(Object.values(EVENT_TYPE));

const MODULE = Object.freeze({
  CUSTOMER: 'customer',
  POS: 'pos',
  DRIVER: 'driver',
  SYSTEM: 'system',
});

const MODULES = Object.freeze(Object.values(MODULE));

const CATEGORIES = Object.freeze([
  'Entradas',
  'Platos fuertes',
  'Bebidas',
  'Postres',
  'Para llevar',
]);

const TRANSITIONS = Object.freeze({
  [STATUS.CREATED]: Object.freeze([STATUS.CONFIRMED, STATUS.CANCELLED]),
  [STATUS.CONFIRMED]: Object.freeze([STATUS.PREPARING, STATUS.CANCELLED]),
  [STATUS.PREPARING]: Object.freeze([STATUS.READY]),
  [STATUS.READY]: Object.freeze([STATUS.OUT_FOR_DELIVERY]),
  [STATUS.OUT_FOR_DELIVERY]: Object.freeze([STATUS.DELIVERED]),
  [STATUS.DELIVERED]: Object.freeze([]),
  [STATUS.CANCELLED]: Object.freeze([]),
});

const STATUS_LABELS = Object.freeze({
  [STATUS.CREATED]: 'Nuevo',
  [STATUS.CONFIRMED]: 'Confirmado',
  [STATUS.PREPARING]: 'Preparando',
  [STATUS.READY]: 'Listo',
  [STATUS.OUT_FOR_DELIVERY]: 'En ruta',
  [STATUS.DELIVERED]: 'Entregado',
  [STATUS.CANCELLED]: 'Cancelado',
});

const POS_LABELS = Object.freeze({
  [POS_STATUS.DRAFT]: 'Borrador',
  [POS_STATUS.PAID]: 'Pagado',
  [POS_STATUS.CANCEL]: 'Cancelado',
});

const ORDER_CODE_PATTERN = /^DOS-\d{4,}$/;

const ROLES = Object.freeze({
  ADMIN: 'admin',
  DRIVER: 'driver',
});

const USER_ROLES = Object.freeze(Object.values(ROLES));

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_MIN_LENGTH = 8;

module.exports = {
  STATUS,
  STATUSES,
  POS_STATUS,
  POS_STATUSES,
  EVENT_TYPE,
  EVENT_TYPES,
  MODULE,
  MODULES,
  CATEGORIES,
  TRANSITIONS,
  STATUS_LABELS,
  POS_LABELS,
  ORDER_CODE_PATTERN,
  ROLES,
  USER_ROLES,
  EMAIL_PATTERN,
  PASSWORD_MIN_LENGTH,
};
