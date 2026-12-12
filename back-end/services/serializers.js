'use strict';

function toPlain(doc) {
  if (doc && typeof doc.toObject === 'function') {
    return doc.toObject();
  }
  return doc || {};
}

function toIso(value) {
  if (value === null || value === undefined) return null;
  return new Date(value).toISOString();
}

function serializeOrder(order) {
  const doc = toPlain(order);
  return {
    code: doc.code,
    restaurantId: doc.restaurantId,
    branch: doc.branch,
    customer: {
      name: doc.customer.name,
      phone: doc.customer.phone,
      address: doc.customer.address,
    },
    items: (doc.items || []).map((item) => ({
      productId: item.productId,
      name: item.name,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    })),
    subtotalCents: doc.subtotalCents,
    totalCents: doc.totalCents,
    status: doc.status,
    posStatus: doc.posStatus,
    driverId: doc.driverId === undefined ? null : doc.driverId,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function serializeEvent(event) {
  const doc = toPlain(event);
  return {
    id: doc._id,
    orderId: doc.orderId,
    type: doc.type,
    label: doc.label,
    from: doc.from === undefined ? null : doc.from,
    to: doc.to === undefined ? null : doc.to,
    actor: doc.actor,
    module: doc.module,
    timestamp: toIso(doc.timestamp),
    traceId: doc.traceId,
    driverId: doc.driverId === undefined ? null : doc.driverId,
  };
}

function serializeProduct(product) {
  const doc = toPlain(product);
  return {
    id: doc._id,
    restaurantId: doc.restaurantId,
    name: doc.name,
    description: doc.description === undefined ? '' : doc.description,
    category: doc.category,
    priceCents: doc.priceCents,
    photo: doc.photo,
    available: doc.available,
  };
}

function serializeDriver(driver) {
  const doc = toPlain(driver);
  return {
    id: doc._id,
    restaurantId: doc.restaurantId,
    name: doc.name,
    phone: doc.phone === undefined ? null : doc.phone,
    active: doc.active,
  };
}

/**
 * Contrato público de un usuario. Nunca incluye `passwordHash`, aunque el
 * documento consultado lo traiga (`select: false` no protege un `+passwordHash`).
 */
function serializeUser(user) {
  const doc = toPlain(user);
  return {
    id: doc._id,
    email: doc.email,
    role: doc.role,
    active: doc.active,
    driverId: doc.driverId === undefined ? null : doc.driverId,
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

function serializeRestaurant(restaurant) {
  const doc = toPlain(restaurant);
  return {
    id: doc._id,
    name: doc.name,
    branch: doc.branch,
    city: doc.city,
    initials: doc.initials,
    currency: doc.currency,
    timeZone: doc.timeZone,
    active: doc.active,
  };
}

module.exports = {
  serializeOrder,
  serializeEvent,
  serializeProduct,
  serializeDriver,
  serializeUser,
  serializeRestaurant,
};
